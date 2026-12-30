// 준비: frontend에서 .nvmrc의 Node 버전으로 npm ci 실행, Google Chrome 설치.
// 실행: backend에서 node --test src/test/js/portal-info.test.cjs (Gradle 테스트와 별도)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const frontend = createRequire(path.resolve(__dirname, '../../../../frontend/package.json'));

let browser;
before(async () => {
  let chromium;
  try {
    ({ chromium } = frontend('playwright'));
  } catch (cause) {
    throw new Error('Playwright를 불러올 수 없습니다. frontend에서 npm ci를 실행해 주세요.', { cause });
  }
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch (cause) {
    throw new Error('Google Chrome 설치 여부와 실행 권한을 확인해 주세요.', { cause });
  }
});
after(async () => { await browser?.close(); });

async function openEditor(t, initial = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'America/New_York' });
  t.after(() => page.close());
  page.setDefaultTimeout(3000);
  const club = {
    id: 'demo', version: 0, name: '기존', category: '학술', division: '중동', tags: ['가'],
    introduction: '한 줄', presidentName: '기존 회장', presidentPhoneNumber: '',
    recruitmentStart: '2030.03.01 09:00', recruitmentEnd: '2030.03.10 09:00',
    recruitmentTarget: '신입생', externalApplicationUrl: 'https://example.org/apply',
    socialLinks: { instagram: 'existing' },
    description: { introDescription: '가'.repeat(600), faqs: [], awards: [] }, ...initial
  };
  const writes = [];
  const recruitmentWrites = [];
  const dialogs = [];
  page.on('dialog', async dialog => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.addInitScript(() => sessionStorage.setItem('devPortalToken', 'mock'));
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== 'https://portal.invalid') return route.abort();
    if (url.pathname === '/dev/edit.html') {
      return route.fulfill({ path: path.resolve(__dirname, '../../main/resources/static/dev/edit.html') });
    }
    if (url.pathname === '/api/club/demo') return route.fulfill({ json: { data: { club } } });
    if (url.pathname === '/api/admin/club/demo/application') return route.fulfill({ json: { data: [] } });
    const recruitment = url.pathname === '/api/admin/club/demo/description';
    if (!recruitment && url.pathname !== '/api/admin/club/demo/info') return route.abort();
    const body = req.postDataJSON();
    const method = req.method();
    (recruitment ? recruitmentWrites : writes).push({ method, body });
    if (method === 'PATCH' && body.version !== club.version) {
      return route.fulfill({ status: 409, json: { statuscode: '100-1' } });
    }
    if (body.changes?.name === '중복') {
      return route.fulfill({ status: 409, json: { statuscode: '600-11', message: '이름 중복' } });
    }
    Object.assign(club, method === 'PATCH' ? body.changes : body);
    club.version++;
    const { recruitmentStart, recruitmentEnd, recruitmentTarget, externalApplicationUrl, ...info } = club;
    const iso = value => value && value.includes('.') && !value.includes('T')
      ? new Date(value.replaceAll('.', '-').replace(' ', 'T') + ':00+09:00').toISOString() : value;
    const saved = recruitment ? {
      id: club.id, version: club.version, recruitmentStart: iso(recruitmentStart),
      recruitmentEnd: iso(recruitmentEnd), recruitmentTarget, externalApplicationUrl, recruitmentStatus: 'CLOSED'
    } : info;
    return route.fulfill({ json: { data: { club: saved } } });
  });
  await page.goto('https://portal.invalid/dev/edit.html?clubId=demo');
  await page.waitForSelector('#editForm');
  const save = () => page.evaluate(() => document.getElementById('btnUpdateInfo').onclick());
  const saveRecruitment = () => page.evaluate(() => document.getElementById('btnUpdateDescription').onclick());
  return { page, club, writes, save, dialogs, recruitmentWrites, saveRecruitment };
}

test('이름만 바꿔도 SNS가 지워지지 않는다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  await page.fill('#editName', '새 이름');
  await save();
  assert.deepEqual(club.socialLinks, { instagram: 'existing' });
  assert.deepEqual(writes, [{ method: 'PATCH', body: { version: 0, changes: { name: '새 이름' } } }]);
});

test('오래된 화면의 저장이 새 장문을 덮지 않고 재확인 후 변경분만 저장한다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  club.description.introDescription = '나'.repeat(600);
  club.version++;
  await page.fill('#editName', '새 이름');
  await save();
  assert.equal(club.description.introDescription[0], '나');
  assert.equal(club.name, '기존');
  assert.equal(writes.length, 1);
  assert.equal(await page.inputValue('#editName'), '새 이름');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { name: '새 이름' } });
  assert.equal(club.description.introDescription, '나'.repeat(600));
});

test('무변경은 생략하고 태그와 한 줄 소개 삭제 후 연속 저장에 새 버전을 쓴다', async t => {
  const { page, writes, save } = await openEditor(t);
  await save();
  assert.equal(writes.length, 0);
  await page.fill('#editTags', '');
  await page.fill('#editIntroduction', '');
  await save();
  assert.deepEqual(writes[0].body.changes, { tags: [], introduction: '' });
  await page.selectOption('#editCategory', '운동');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { category: '운동' } });
});

test('동일 항목 충돌을 취소하면 초안이 유지되고 다시 눌러도 자동 덮어쓰지 않는다', async t => {
  const { page, club, dialogs, save } = await openEditor(t);
  await page.fill('#editName', '초안');
  club.name = '다른 이름';
  club.version++;
  await save();
  await save();
  assert.equal(club.name, '다른 이름');
  assert.equal(await page.inputValue('#editName'), '초안');
  assert.match(dialogs[0], /다른 이름/);
});

test('버전이 없으면 저장하지 않는다', async t => {
  const { page, writes, save } = await openEditor(t, { version: null });
  await page.fill('#editName', '새 이름');
  await save();
  assert.equal(writes.length, 0);
});

test('이름 중복은 버전 충돌과 구분한다', async t => {
  const { page, save } = await openEditor(t);
  await page.fill('#editName', '중복');
  await save();
  assert.match(await page.textContent('#infoResult'), /중복/);
});

test('충돌 확인 후에도 직접 저장해야 하며 다른 항목은 최신 상태로 유지한다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  await page.fill('#editName', '내 이름');
  club.name = '새 이름';
  club.presidentName = '변경된 회장';
  club.version++;
  await save();
  assert.equal(writes.length, 1);
  assert.equal(club.name, '새 이름');
  assert.equal(await page.inputValue('#editPresidentName'), '변경된 회장');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { name: '내 이름' } });
  assert.equal(club.name, '내 이름');
});

test('모집정보 PATCH와 약력 저장은 서로의 초안을 보존하고 성공 버전을 공유한다', async t => {
  const { page, writes, save, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editPresidentName', '새 회장');
  await page.fill('#editRecruitmentTarget', '전 학년');
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites, [
    { method: 'PATCH', body: { version: 0, changes: { recruitmentTarget: '전 학년' } } }
  ]);
  await page.fill('#editRecruitmentTarget', '재학생');
  await save();
  assert.deepEqual(writes[0].body, { version: 1, changes: { presidentName: '새 회장' } });
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[1].body, { version: 2, changes: { recruitmentTarget: '재학생' } });
});

test('모집 기간만 수정하면 한국 시간으로 시작과 종료만 보내고 외부 URL을 보존한다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await saveRecruitment();
  await page.fill('#editExternalUrl', '임시 입력');
  await page.fill('#editExternalUrl', club.externalApplicationUrl);
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 0);
  await page.fill('#editRecruitmentEnd', '2030-03-17T10:30');
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites, [{ method: 'PATCH', body: { version: 0, changes: {
    recruitmentStart: '2030-03-01T00:00:00.000Z', recruitmentEnd: '2030-03-17T01:30:00.000Z'
  } } }]);
  assert.equal(club.externalApplicationUrl, 'https://example.org/apply');
  assert.equal(await page.inputValue('#editRecruitmentEnd'), '2030-03-17T10:30');
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 1);
});

test('모집 기간만 바꿀 때 단일 행 입력창이 제거한 줄바꿈을 서버 원문에 덮어쓰지 않는다', async t => {
  const initial = { recruitmentTarget: '전 학년\n지원 가능', externalApplicationUrl: 'https://example.org/apply\r\n' };
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t, initial);
  await page.fill('#editRecruitmentEnd', '2030-03-17T09:00');
  await saveRecruitment();
  assert.deepEqual(Object.keys(recruitmentWrites[0].body.changes), ['recruitmentStart', 'recruitmentEnd']);
  assert.equal(club.externalApplicationUrl, initial.externalApplicationUrl);
  assert.equal(club.recruitmentTarget, initial.recruitmentTarget);
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 1);
});

for (const [field, selector, mine, latest] of [
  ['recruitmentTarget', '#editRecruitmentTarget', '전 학년지원 가능', '전 학년\n지원 가능'],
  ['externalApplicationUrl', '#editExternalUrl', 'https://example.org/new', 'https://example.org/new\r\n']
]) {
  for (const choice of ['내 입력 유지', '최신 값 사용']) {
    test('줄바꿈만 다른 충돌에서 ' + choice + ' — ' + field, async t => {
      const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
      await page.fill(selector, mine);
      Object.assign(club, { version: 1, [field]: latest });
      await page.click('#btnUpdateDescription');
      await page.getByRole('dialog').getByRole('button', { name: choice }).click();
      await page.waitForSelector('#btnUpdateDescription:enabled');
      assert.equal(recruitmentWrites.length, 1);
      assert.equal(club[field], latest);
      assert.equal(await page.inputValue(selector), mine);

      if (choice === '내 입력 유지') {
        assert.match(await page.textContent('#descResult'), /다시/);
        await saveRecruitment();
        assert.deepEqual(recruitmentWrites[1].body, { version: 1, changes: { [field]: mine } });
        assert.equal(club[field], mine);
      } else {
        await saveRecruitment();
        assert.equal(recruitmentWrites.length, 1);
      }

      // 다음 편집에서 선택을 재전송하거나 최신 원문의 줄바꿈을 지우지 않는다.
      await page.fill('#editRecruitmentEnd', '2030-03-17T09:00');
      await saveRecruitment();
      assert.deepEqual(Object.keys(recruitmentWrites.at(-1).body.changes), ['recruitmentStart', 'recruitmentEnd']);
      assert.equal(club[field], choice === '내 입력 유지' ? mine : latest);
    });
  }
}

test('줄바꿈 충돌에서 유지한 입력은 다른 항목의 재충돌 후에도 남고 최신 URL은 보존된다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editRecruitmentTarget', '전 학년');
  Object.assign(club, { version: 1, recruitmentTarget: '전\n 학년' });
  await page.click('#btnUpdateDescription');
  await page.getByRole('dialog').getByRole('button', { name: '내 입력 유지' }).click();
  await page.waitForSelector('#btnUpdateDescription:enabled');
  const url = 'https://example.org/other\r\n';
  Object.assign(club, { version: 2, externalApplicationUrl: url });
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 2);
  assert.equal(club.recruitmentTarget, '전\n 학년');
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[2].body, { version: 2, changes: { recruitmentTarget: '전 학년' } });
  assert.equal(club.externalApplicationUrl, url);
});

test('모집 재저장 전 다른 변경이 추가되면 다시 충돌을 확인하고 최신 URL을 보존한다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editRecruitmentTarget', '재학생');
  for (const version of [1, 2]) {
    Object.assign(club, { version, externalApplicationUrl: 'https://example.org/' + version });
    await saveRecruitment();
    assert.equal(club.recruitmentTarget, '신입생');
    assert.equal(await page.inputValue('#editExternalUrl'), club.externalApplicationUrl);
  }
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites.map(w => w.body.version), [0, 1, 2]);
  assert.equal(club.externalApplicationUrl, 'https://example.org/2');
  assert.equal(club.recruitmentTarget, '재학생');
});

test('모집 URL만 변경하고 명시적으로 비울 때만 null을 보낸다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editExternalUrl', 'https://example.org/new');
  await saveRecruitment();
  await page.fill('#editExternalUrl', '');
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites.map(w => w.body), [
    { version: 0, changes: { externalApplicationUrl: 'https://example.org/new' } },
    { version: 1, changes: { externalApplicationUrl: null } }
  ]);
  assert.equal(club.externalApplicationUrl, null);
  assert.equal(await page.inputValue('#editRecruitmentTarget'), '신입생');
});

test('모집 기간 한쪽 삭제와 역순은 거절하고 양쪽 삭제만 전송한다', async t => {
  const { page, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editRecruitmentEnd', '');
  await saveRecruitment();
  await page.fill('#editRecruitmentEnd', '2030-02-20T09:00');
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 0);
  await page.fill('#editRecruitmentStart', '');
  await page.fill('#editRecruitmentEnd', '');
  await page.fill('#editRecruitmentTarget', '');
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[0].body.changes,
    { recruitmentStart: null, recruitmentEnd: null, recruitmentTarget: null });
});

test('모집 충돌 후 다른 사람이 바꾼 URL을 표시하고 내 대상만 수동 재저장한다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editRecruitmentTarget', '전 학년');
  Object.assign(club, { externalApplicationUrl: 'https://example.org/latest', version: 1 });
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 1);
  assert.equal(club.recruitmentTarget, '신입생');
  assert.equal(await page.inputValue('#editExternalUrl'), 'https://example.org/latest');
  assert.equal(await page.inputValue('#editRecruitmentTarget'), '전 학년');
  assert.match(await page.textContent('#descResult'), /다시/);
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[1].body, { version: 1, changes: { recruitmentTarget: '전 학년' } });
  assert.equal(club.externalApplicationUrl, 'https://example.org/latest');
});

test('모집 변경분 중 이미 반영된 값은 다시 전송하지 않는다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editExternalUrl', '');
  await page.fill('#editRecruitmentTarget', '전 학년');
  Object.assign(club, { externalApplicationUrl: '', version: 1 });
  await saveRecruitment();
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[1].body, { version: 1, changes: { recruitmentTarget: '전 학년' } });
  await page.fill('#editRecruitmentTarget', '재학생');
  Object.assign(club, { recruitmentTarget: '재학생', version: 3 });
  await saveRecruitment();
  assert.match(await page.textContent('#descResult'), /이미/);
  await saveRecruitment();
  assert.equal(recruitmentWrites.length, 3);
});

test('모집 URL과 대상이 모두 충돌하면 항목별로 최신 값과 내 입력을 선택한다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.fill('#editExternalUrl', 'https://example.org/mine');
  await page.fill('#editRecruitmentTarget', '전 학년');
  Object.assign(club, { version: 1, recruitmentTarget: '재학생', externalApplicationUrl: 'https://example.org/new' });
  await page.click('#btnUpdateDescription');
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /재학생/);
  await dialog.getByRole('button', { name: '내 입력 유지' }).click();
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /https:\/\/example.org\/new/);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  await dialog.getByRole('button', { name: '최신 값 사용' }).click();
  await page.waitForSelector('#btnUpdateDescription:enabled');
  assert.equal(recruitmentWrites.length, 1);
  assert.equal(await page.inputValue('#editExternalUrl'), club.externalApplicationUrl);
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[1].body, { version: 1, changes: { recruitmentTarget: '전 학년' } });
});

test('모집 시작일과 종료일을 따로 바꿔도 기간 전체를 비교하고 취소하면 원래 초안을 유지한다', async t => {
  const { page, club, recruitmentWrites } = await openEditor(t);
  await page.fill('#editRecruitmentEnd', '2030-03-17T09:00');
  Object.assign(club, { version: 1, recruitmentStart: '2030.03.02 09:00' });
  for (let i = 0; i < 2; i++) {
    await page.click('#btnUpdateDescription');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.match(await dialog.textContent(), /모집 기간/);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#btnUpdateDescription:enabled');
  }
  assert.deepEqual(recruitmentWrites.map(w => w.body.version), [0, 0]);
  assert.equal(await page.inputValue('#editRecruitmentEnd'), '2030-03-17T09:00');
});

for (const area of ['info', 'description']) {
  test('다른 영역의 충돌 재조회가 모집정보나 약력의 기존 버전을 앞당기지 않는다 — ' + area, async t => {
    const { page, club, writes, save, recruitmentWrites, saveRecruitment } = await openEditor(t);
    await page.fill('#editName', '약력 초안');
    await page.fill('#editRecruitmentTarget', '모집 초안');
    Object.assign(club, { version: 1, presidentName: '다른 회장', externalApplicationUrl: 'https://example.org/other' });
    const [first, second] = area === 'info' ? [save, saveRecruitment] : [saveRecruitment, save];
    await first();
    await first();
    await second();
    assert.equal(writes[0].body.version, 0);
    assert.equal(recruitmentWrites[0].body.version, 0);
    assert.equal(club.version, 2);
    assert.equal(await page.inputValue('#editName'), '약력 초안');
    assert.equal(await page.inputValue('#editRecruitmentTarget'), '모집 초안');
    await second();
    assert.equal(club.version, 3);
    assert.equal(club.presidentName, '다른 회장');
    assert.equal(club.externalApplicationUrl, 'https://example.org/other');
  });
}

for (const invalid of [{ version: null }, { version: -1 }, { version: '0' },
  { externalApplicationUrl: undefined }, { recruitmentStart: '잘못된 날짜' }]) {
  test('모집 조회 기준이 불완전하면 저장 차단 — ' + Object.keys(invalid)[0] + ' ' + JSON.stringify(invalid), async t => {
    const { page, recruitmentWrites, saveRecruitment } = await openEditor(t, invalid);
    await page.fill('#editRecruitmentTarget', '내 초안');
    await saveRecruitment();
    assert.equal(recruitmentWrites.length, 0);
    assert.match(await page.textContent('#descResult'), /다시/);
  });
}

test('모집 충돌 재조회가 불완전하면 기존 초안과 버전을 유지한다', async t => {
  const { page, club, recruitmentWrites, saveRecruitment } = await openEditor(t);
  await page.fill('#editRecruitmentTarget', '내 초안');
  club.version++;
  await page.route('**/api/club/demo', route => route.fulfill({
    json: { data: { club: { ...club, externalApplicationUrl: undefined } } }
  }), { times: 1 });
  await saveRecruitment();
  assert.equal(await page.inputValue('#editRecruitmentTarget'), '내 초안');
  assert.match(await page.textContent('#descResult'), /최신/);
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites.map(w => w.body.version), [0, 0]);
});

test('모집 저장 성공 응답에 URL이 누락되면 초안을 지우거나 재전송하지 않는다', async t => {
  const { page, club, saveRecruitment } = await openEditor(t);
  let count = 0;
  await page.route('**/api/admin/club/demo/description', route => {
    count++;
    return route.fulfill({ json: { data: { club: { ...club, version: 1, externalApplicationUrl: undefined } } } });
  });
  await page.fill('#editExternalUrl', 'https://example.org/draft');
  await saveRecruitment();
  assert.match(await page.textContent('#descResult'), /저장 결과/);
  assert.equal(await page.inputValue('#editExternalUrl'), 'https://example.org/draft');
  await saveRecruitment();
  assert.equal(count, 1);
});

test('모집 저장 중 중복 전송을 막고 실패 후 초안을 그대로 재시도한다', async t => {
  const { page, recruitmentWrites, saveRecruitment } = await openEditor(t);
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  await page.route('**/api/admin/club/demo/description', async route => {
    await paused;
    await route.fulfill({ status: 503, json: { message: '일시 실패' } });
  }, { times: 1 });
  await page.fill('#editRecruitmentTarget', '내 초안');
  await page.click('#btnUpdateDescription');
  try {
    assert.ok(await page.isDisabled('#editExternalUrl'));
    assert.ok(await page.isDisabled('#btnUpdateInfo'));
    await saveRecruitment();
    assert.equal(recruitmentWrites.length, 0);
  } finally {
    release();
  }
  await page.waitForSelector('#btnUpdateDescription:enabled');
  assert.match(await page.textContent('#descResult'), /일시 실패/);
  await saveRecruitment();
  assert.deepEqual(recruitmentWrites[0].body, { version: 0, changes: { recruitmentTarget: '내 초안' } });
});

test('충돌 후 재조회가 실패하면 기존 초안을 유지한다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  club.version++;
  await page.route('**/api/club/demo', route => route.fulfill({ status: 500, json: { message: '조회 실패' } }));
  await page.fill('#editName', '내 초안');
  await save();
  assert.equal(writes.length, 1);
  assert.equal(await page.inputValue('#editName'), '내 초안');
  assert.equal(await page.isEnabled('#editName'), true);
  assert.equal(await page.textContent('#infoResult'), '조회 실패');
});

test('저장 응답에 새 버전이 없으면 성공으로 표시하거나 재전송하지 않는다', async t => {
  const { page, club, save } = await openEditor(t);
  let count = 0;
  await page.route('**/api/admin/club/demo/info', route => {
    count++;
    return route.fulfill({ json: { data: { club } } });
  });
  await page.fill('#editName', '새 이름');
  await save();
  assert.match(await page.textContent('#infoResult'), /저장 결과/);
  await save();
  assert.equal(count, 1);
});

for (const [label, response] of [
  ['ID와 버전만 있는 응답', () => ({ id: 'demo', version: 1 })],
  ['필드 하나 누락', club => ({ ...club, version: 1, presidentName: undefined })],
  ['잘못된 태그 원소', club => ({ ...club, version: 1, tags: [42] })],
  ['잘못된 문자열 타입', club => ({ ...club, version: 1, introduction: {} })],
  ['다른 동아리', club => ({ ...club, id: 'other', version: 1 })],
  ['잘못된 JSON', () => null]
]) {
  test('저장 결과 검증 실패 시 초안 유지 및 재전송 차단 — ' + label, async t => {
    const { page, club, save } = await openEditor(t);
    let count = 0;
    await page.route('**/api/admin/club/demo/info', route => {
      count++;
      const saved = response(club);
      return route.fulfill(saved ? { json: { data: { club: saved } } } : { body: '{' });
    });
    await page.fill('#editName', '내 초안');
    await save();
    assert.equal(await page.inputValue('#editName'), '내 초안');
    assert.equal(await page.inputValue('#editPresidentName'), '기존 회장');
    assert.match(await page.textContent('#infoResult'), /저장 결과/);
    await save();
    assert.equal(count, 1);
  });
}

for (const [label, invalid] of [
  ['버전 없음', { version: null }],
  ['동일 버전', { version: 2 }],
  ['이전 버전', { version: 1 }],
  ['소수 버전', { version: 3.5 }],
  ['안전 범위 초과', { version: Number.MAX_SAFE_INTEGER + 1 }],
  ['태그 타입 오류', { tags: '가' }],
  ['필드 누락', { introduction: undefined }]
]) {
  test('충돌 재조회 실패 시 화면과 최초 버전 유지 — ' + label, async t => {
    const { page, club, writes, save, dialogs } = await openEditor(t, { version: 2 });
    await page.fill('#editName', '내 초안');
    Object.assign(club, { version: 3, presidentName: '새 회장' });
    await page.route('**/api/club/demo', route => route.fulfill({
      json: { data: { club: { ...club, ...invalid } } }
    }), { times: 1 });
    await save();
    assert.match(await page.textContent('#infoResult'), /최신 정보를 확인할 수 없/);
    assert.equal(await page.inputValue('#editName'), '내 초안');
    assert.equal(await page.inputValue('#editPresidentName'), '기존 회장');
    await save();
    assert.equal(writes[1].body.version, 2);
    assert.equal(await page.inputValue('#editPresidentName'), '새 회장');
    assert.equal(dialogs.length, 0);
  });
}

test('다른 관리자가 이미 같은 값을 저장했다면 재저장을 안내하지 않는다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  await page.fill('#editName', '같은 이름');
  club.name = '같은 이름';
  club.version++;
  await save();
  assert.match(await page.textContent('#infoResult'), /이미.*반영/);
  await save();
  assert.equal(writes.length, 1);
});

test('일부만 이미 반영된 경우 나머지 변경분만 재저장한다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  await page.fill('#editName', '같은 이름');
  await page.fill('#editIntroduction', '새 소개');
  club.name = '같은 이름';
  club.version++;
  await save();
  assert.match(await page.textContent('#infoResult'), /다시 눌러/);
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { introduction: '새 소개' } });
});

test('선택 항목의 명시적 null은 빈 값으로 표시하고 다음 저장에서 제외한다', async t => {
  const { page, writes, save } = await openEditor(t, {
    presidentName: null, presidentPhoneNumber: null, tags: null, introduction: null
  });
  await page.fill('#editName', '새 이름');
  await save();
  assert.equal(await page.textContent('#infoResult'), '저장됨');
  await page.fill('#editIntroduction', '설명');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { introduction: '설명' } });
});

for (const tags of [[' 가 '], ['가', ''], ['가,나']]) {
  test('다른 항목만 바뀌면 원본 태그를 충돌로 오인하지 않는다 — ' + JSON.stringify(tags), async t => {
    const { page, club, dialogs, save, writes } = await openEditor(t, { tags });
    await save();
    assert.equal(writes.length, 0);
    await page.fill('#editTags', '다');
    club.presidentName = '새 회장';
    club.version++;
    await save();
    assert.equal(dialogs.length, 0);
    assert.equal(await page.inputValue('#editPresidentName'), '새 회장');
    await save();
    assert.deepEqual(writes[1].body, { version: 1, changes: { tags: ['다'] } });
  });
}

for (const [beforeTags, afterTags] of [
  [['가,나'], ['가', '나']],
  [['가', '나'], ['가,나']],
  [['가'], ['나']]
]) {
  test('서버 태그 변경 시 확인 없이 덮어쓰지 않는다 — ' + JSON.stringify(afterTags), async t => {
    const { page, club, dialogs, save, writes } = await openEditor(t, { tags: beforeTags });
    await page.fill('#editTags', '다');
    club.tags = afterTags;
    club.version++;
    await save();
    assert.equal(dialogs.length, 1);
    assert.ok(dialogs[0].includes(JSON.stringify(afterTags)));
    assert.equal(await page.inputValue('#editTags'), '다');
    await save();
    assert.deepEqual(writes.map(write => write.body.version), [0, 0]);
    assert.deepEqual(club.tags, afterTags);
  });
}

test('충돌 재조회와 저장 성공 후 각각 새 서버 태그를 비교 기준으로 쓴다', async t => {
  const { page, club, dialogs, save } = await openEditor(t);
  await page.fill('#editName', '새 이름');
  club.tags = [' 나'];
  club.version++;
  await save();
  await page.fill('#editTags', '다');
  club.version++;
  await save();
  assert.equal(dialogs.length, 0);
  await save();
  assert.deepEqual(club.tags, ['다']);
  await page.fill('#editTags', '라');
  club.version++;
  await save();
  assert.equal(dialogs.length, 0);
});

for (const tags of [['가,나'], [' 가', '나 '], ['가', '', '나']]) {
  test('충돌 후 화면 표시가 같은 태그도 내 입력을 유지하면 최신 버전으로 저장한다 — ' + JSON.stringify(tags), async t => {
    const { page, club, save, writes } = await openEditor(t);
    page.removeAllListeners('dialog');
    page.on('dialog', dialog => dialog.accept());
    await page.fill('#editTags', '가,나');
    club.tags = tags;
    club.version++;
    await save();
    assert.equal(writes.length, 1);
    assert.match(await page.textContent('#infoResult'), /다시 눌러/);
    await save();
    assert.deepEqual(writes[1].body, { version: 1, changes: { tags: ['가', '나'] } });
    assert.deepEqual(club.tags, ['가', '나']);
    await save();
    assert.equal(writes.length, 2);
  });
}

test('태그를 편집하지 않은 충돌에서는 최신 태그 원문을 보존하고 이름만 재저장한다', async t => {
  const { page, club, save, writes, dialogs } = await openEditor(t);
  await page.fill('#editName', '새 이름');
  club.tags = [' 가,나 ', ''];
  club.version++;
  await save();
  assert.equal(dialogs.length, 0);
  assert.equal(await page.inputValue('#editTags'), ' 가,나 ,');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { name: '새 이름' } });
  assert.deepEqual(club.tags, [' 가,나 ', '']);
});

test('태그가 서버 원본과 이미 같아지면 반복 충돌 후 재전송하지 않는다', async t => {
  const { page, club, save, writes } = await openEditor(t);
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  await page.fill('#editTags', '가,나');
  club.tags = ['가,나'];
  club.version++;
  await save();
  club.tags = ['가', '나'];
  club.version++;
  await save();
  assert.equal(writes.length, 2);
  assert.match(await page.textContent('#infoResult'), /이미 최신/);
  await save();
  assert.equal(writes.length, 2);
});
