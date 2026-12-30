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
  const page = await browser.newPage({ serviceWorkers: 'block' });
  t.after(() => page.close());
  page.setDefaultTimeout(3000);
  const club = {
    id: 'demo', version: 0, name: '기존', category: '학술', division: '중동', tags: ['가'],
    introduction: '한 줄', presidentName: '기존 회장', presidentPhoneNumber: '',
    socialLinks: { instagram: 'existing' },
    description: { introDescription: '가'.repeat(600), faqs: [], awards: [] }, ...initial
  };
  const writes = [];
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
    if (url.pathname !== '/api/admin/club/demo/info') return route.abort();
    const body = req.postDataJSON();
    const method = req.method();
    writes.push({ method, body });
    if (method === 'PATCH' && body.version !== club.version) {
      return route.fulfill({ status: 409, json: { statuscode: '100-1' } });
    }
    if (body.changes?.name === '중복') {
      return route.fulfill({ status: 409, json: { statuscode: '600-11', message: '이름 중복' } });
    }
    Object.assign(club, method === 'PATCH' ? body.changes : body);
    club.version++;
    return route.fulfill({ json: { data: { club } } });
  });
  await page.goto('https://portal.invalid/dev/edit.html?clubId=demo');
  await page.waitForSelector('#editForm');
  const save = () => page.evaluate(() => document.getElementById('btnUpdateInfo').onclick());
  return { page, club, writes, save, dialogs };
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

test('모집정보 PUT 이후에도 약력 초안을 보존하고 최신 버전으로 재시도한다', async t => {
  const { page, club, writes, save } = await openEditor(t);
  let method;
  await page.route('**/api/admin/club/demo/description', route => {
    method = route.request().method();
    club.version++;
    return route.fulfill({ json: { data: 'ok' } });
  });
  await page.fill('#editPresidentName', '새 회장');
  await page.evaluate(() => document.getElementById('btnUpdateDescription').onclick());
  assert.equal(method, 'PUT');
  await save();
  assert.equal(writes.length, 1);
  assert.equal(await page.inputValue('#editPresidentName'), '새 회장');
  await save();
  assert.deepEqual(writes[1].body, { version: 1, changes: { presidentName: '새 회장' } });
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
