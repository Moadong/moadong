import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const origin = 'https://qa.invalid';
const clubId = 'a'.repeat(24);
const jwt = (n, sub = 'A') =>
  'mock.' +
  Buffer.from(JSON.stringify({ sub, n })).toString('base64url') +
  '.mock';
let browser, bundle;
before(async () => {
  const src = fileURLToPath(new URL('../src', import.meta.url));
  const result = await build({
    stdin: {
      contents: `
        export { secureFetch } from './apis/auth/secureFetch';
        export { login, logout, changePassword } from './apis/auth';
        export { sessionRevision, confirmOwner, subscribeSession } from './apis/auth/adminSession';
      `,
      resolveDir: src,
    },
    alias: { '@': src },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'api',
    define: {
      'import.meta.env.DEV': 'false',
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(origin),
      'process.env.NODE_ENV': '"production"',
    },
  });
  bundle = result.outputFiles[0].text;
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND',
    ],
  });
});
after(async () => browser?.close());

for (const mode of [
  'delayed',
  'late-start',
  'late-legacy',
  'late-no-storage',
  'same-token',
  'same-delayed',
  'same-delayed-wrong-owner',
  'missing',
  'no-channel',
  'no-indexeddb',
  'both-disabled',
  'same-wrong-owner',
]) {
  test('두 관리자 탭의 갱신 인계 - ' + mode, { timeout: 10000 }, async (t) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    t.after(() => ctx.close());
    const tabs = [await ctx.newPage(), await ctx.newPage()];
    const attempts = [[], []];
    const verifications = [0, 0];
    const same = mode.startsWith('same-');
    const delayed401 = mode.startsWith('same-delayed');
    const wrongOwner = mode.endsWith('wrong-owner');
    const secondSent = signal();
    const release401 = signal();
    const authorizations = [[], []];
    let refreshes = 0;
    let release;
    const firstRefresh = new Promise((resolve) => {
      release = resolve;
    });
    await ctx.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const index = tabs.indexOf(req.frame().page());
      if (url.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html>',
        });
      if (url.pathname === '/auth/user/find/club') {
        verifications[index]++;
        const mismatch = wrongOwner && index === 1 && verifications[index] > 1;
        return route.fulfill({
          json: { data: { clubId: mismatch ? 'b'.repeat(24) : clubId } },
        });
      }
      if (url.pathname === '/auth/user/refresh') {
        refreshes++;
        if (refreshes === 1) await firstRefresh;
        return route.fulfill({
          json: { data: { accessToken: jwt(same ? 1 : 2) } },
        });
      }
      if (url.pathname !== '/draft') return route.abort();
      attempts[index].push(req.postDataJSON());
      authorizations[index].push(req.headers().authorization);
      if (delayed401 && index === 1 && attempts[index].length === 1) {
        secondSent.resolve();
        await release401.promise;
      }
      return route.fulfill({
        status: attempts[index].length === 1 ? 401 : 200,
        json: {},
      });
    });
    for (const [index, tab] of tabs.entries()) {
      await tab.goto(origin);
      await tab.evaluate(
        ({ initial, mode, index }) => {
          if (!index) {
            localStorage.setItem('accessToken', initial);
            if (mode !== 'late-legacy')
              localStorage.setItem('adminSessionEpoch', crypto.randomUUID());
          }
          if (['no-channel', 'both-disabled', 'late-no-storage'].includes(mode))
            delete window.BroadcastChannel;
          if (
            ['no-indexeddb', 'both-disabled', 'late-no-storage'].includes(mode)
          )
            Object.defineProperty(window, 'indexedDB', { value: undefined });
          if (!index || mode.startsWith('same-delayed')) return;
          // 잠금 획득 뒤에도 이전 저장값만 보이는 탭을 재현한다. 알림만으로 재전송할 수 없다.
          const read = Storage.prototype.getItem;
          let lag = true;
          Storage.prototype.getItem = function (key) {
            if (lag && key === 'accessToken') return initial;
            if (lag && key === 'adminTokenRotation') return null;
            return read.call(this, key);
          };
          const lock = navigator.locks.request.bind(navigator.locks);
          navigator.locks.request = (...args) => {
            window.queued = true;
            const run = args.pop();
            return lock(...args, async (held) => {
              if (mode !== 'missing')
                setTimeout(
                  () => {
                    lag = false;
                  },
                  mode === 'both-disabled' ? 45 : 200,
                );
              return run(held);
            });
          };
        },
        { initial: jwt(1), mode, index },
      );
      await tab.addScriptTag({ content: bundle });
    }
    const save = (index) =>
      tabs[index].evaluate(
        async ({ clubId, index }) => {
          try {
            return (
              await window.api.secureFetch('/draft', {
                method: 'PATCH',
                expectedClubId: clubId,
                body: JSON.stringify({ clubId, index }),
              })
            ).status;
          } catch (e) {
            return e.message;
          }
        },
        { clubId, index },
      );
    const started = tabs[0].waitForRequest(origin + '/auth/user/refresh', {
      timeout: 3000,
    });
    const first = save(0);
    try {
      await started;
      // 인계 기록이 이미 저장된 후에야 이 탭이 만료된 토큰으로 요청하는 경우.
      if (mode.startsWith('late-')) {
        release();
        await first;
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      const second = save(1);
      if (delayed401) {
        // 두 번째 요청을 보낸 뒤 첫 탭의 갱신이 끝나고 전파 기한도 지난 시점에 401을 돌려준다.
        await secondSent.promise;
        release();
        await first;
        await new Promise((resolve) => setTimeout(resolve, 1100));
        release401.resolve();
      } else {
        await tabs[1].waitForFunction(() => window.queued, null, {
          timeout: 2000,
        });
        release();
      }
      const result = await Promise.all([first, second]);
      assert.equal(refreshes, 1);
      assert.equal(result[0], 200);
      if (mode === 'missing')
        assert.match(result[1], /계정을 확인할 수 없어요/);
      else if (wrongOwner) assert.match(result[1], /계정이 변경/);
      else assert.equal(result[1], 200);
      for (const [i, requests] of attempts.entries()) {
        const blocked = i === 1 && (mode === 'missing' || wrongOwner);
        assert.deepEqual(
          requests,
          Array(blocked ? 1 : 2).fill({ clubId, index: i }),
        );
        if (!blocked) {
          assert.equal(verifications[i], 2);
          assert.equal(authorizations[i][1], 'Bearer ' + jwt(same ? 1 : 2));
        }
      }
    } finally {
      release();
      release401.resolve();
    }
  });
}

for (const newerLogin of [false, true]) {
  test(
    `로그인 2xx 후 임대권 상실 - 새 로그인 ${newerLogin}`,
    { timeout: 10000 },
    async (t) => {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      t.after(() => ctx.close());
      const page = await ctx.newPage();
      const calls = [];
      await ctx.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === '/')
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html>',
          });
        calls.push([url.pathname, req.headers().authorization]);
        if (url.pathname === '/auth/user/login')
          return route.fulfill({
            headers: {
              'set-cookie': 'refreshToken=next; Secure; HttpOnly; Path=/',
            },
            json: { data: { accessToken: 'mock-B', clubId: 'b'.repeat(24) } },
          });
        return route.fulfill({ json: {} });
      });
      await page.goto(origin);
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'locks', { value: undefined });
        localStorage.setItem('accessToken', 'mock-A');
        localStorage.setItem('adminSessionEpoch', 'initial');
      });
      await page.addScriptTag({ content: bundle });
      const outcome = await page.evaluate(async (newer) => {
        const read = Response.prototype.text;
        Response.prototype.text = function () {
          // 응답 헤더가 쿠키를 교체하고 본문을 소비하는 사이 다른 탭이 임대를 가져간다.
          localStorage.setItem('adminRefreshLease', 'other');
          if (newer) {
            localStorage.setItem('adminSessionEpoch', 'newer');
            localStorage.setItem('accessToken', 'mock-C');
          }
          return read.call(this);
        };
        const login = await window.api.login('sample', 'sample').then(
          () => 'ok',
          () => 'blocked',
        );
        Response.prototype.text = read;
        const protectedRead = await window.api.secureFetch('/protected').then(
          (r) => r.status,
          () => 'blocked',
        );
        return {
          login,
          protectedRead,
          lease: localStorage.getItem('adminRefreshLease'),
        };
      }, newerLogin);
      assert.equal(
        (await ctx.cookies(origin)).find((c) => c.name === 'refreshToken')
          ?.value,
        'next',
      );
      assert.equal(outcome.login, 'blocked');
      assert.equal(outcome.lease, 'other');
      assert.equal(outcome.protectedRead, newerLogin ? 200 : 'blocked');
      const expected = [['/auth/user/login', undefined]];
      if (newerLogin) expected.push(['/protected', 'Bearer mock-C']);
      assert.deepEqual(calls, expected);
    },
  );
}

// CI의 Node 20에는 Promise.withResolvers()가 없어 직접 만든다.
function signal() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// 구버전 탭은 로그인 식별자를 쓰지 않는다. 계정 교체 직후 갱신하면 마커만 새로 남는다.
for (const [mode, legacy, updated, marker] of [
  ['구버전 계정 교체 후 갱신', true, jwt(2, 'B'), 'next'],
  ['기존 식별자가 남은 계정 교체 후 갱신', false, jwt(2, 'B'), 'next'],
  ['해석할 수 없는 토큰', true, 'invalid', 'next'],
  ['공백 마커', false, jwt(2), ' '],
]) {
  test(
    '로그인 대기 중 재시도 안내 생략 - ' + mode,
    { timeout: 10000 },
    async (t) => {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      t.after(() => ctx.close());
      let requests = 0;
      await ctx.route('**/*', (route) => {
        if (route.request().url() === origin + '/')
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html>',
          });
        requests++;
        return route.abort();
      });
      const peer = await ctx.newPage();
      const page = await ctx.newPage();
      await peer.goto(origin);
      await peer.evaluate(
        ({ legacy, initial }) => {
          if (!legacy) localStorage.setItem('adminSessionEpoch', 'initial');
          localStorage.setItem('accessToken', initial);
          localStorage.setItem('adminTokenRotation', 'previous');
          navigator.locks.request(
            'moadong-admin-refresh',
            () =>
              new Promise((resolve) => {
                window.release = resolve;
              }),
          );
        },
        { legacy, initial: jwt(1) },
      );
      await peer.waitForFunction(() => !!window.release);
      await page.goto(origin);
      await page.addScriptTag({ content: bundle });
      const pending = page.evaluate(async () => {
        try {
          await window.api.login('sample', 'sample');
          return 'sent';
        } catch (error) {
          return error.message;
        }
      });
      await peer.waitForFunction(async () =>
        (await navigator.locks.query()).pending.some(
          (lock) => lock.name === 'moadong-admin-refresh',
        ),
      );
      await peer.evaluate(
        ({ marker, updated }) => {
          localStorage.removeItem('adminTokenRotation');
          localStorage.setItem('adminTokenRotation', marker);
          localStorage.setItem('accessToken', updated);
          window.release();
        },
        { marker, updated },
      );
      assert.match(await pending, /계정이 변경/);
      assert.equal(requests, 0);
      assert.equal(
        await page.evaluate(() => localStorage.getItem('accessToken')),
        updated,
      );
    },
  );
}

// 첫 응답을 붙잡고 두 번째 탭이 실제로 같은 Web Lock에 진입을 요청한 후에만 돌려준다.
for (const [first, second, expected, fault] of [
  ['login', 'login', ['login']],
  ['login', 'logout', ['login']],
  ['login', 'refresh', ['login']],
  ['logout', 'password', ['logout']],
  ['logout', 'refresh', ['logout']],
  ['password', 'password', ['password']],
  ['password', 'logout', ['password', 'logout']],
  ['password', 'refresh', ['password', 'refresh']],
  ['refresh', 'password', ['refresh', 'password']],
  ['refresh', 'logout', ['refresh', 'logout']],
  ['refresh', 'login', ['refresh', 'login']],
  ['refresh', 'login', ['refresh'], 'login-screen'],
  ['refresh', 'login', ['refresh'], 'login-screen-legacy'],
  ['refresh', 'login', ['refresh', 'login'], 'login-screen-same-token'],
  ['login', 'login', ['login'], 'login-screen'],
  ['logout', 'login', ['logout'], 'login-screen'],
  ['expired', 'refresh', ['expired', 'refresh', 'password']],
  ['expired', 'logout', ['expired', 'logout']],
  ['expired', 'login', ['expired', 'login']],
  ['expired', 'password', ['expired', 'refresh'], 'refresh-503'],
  ['password', 'password', ['password'], 'put-400'],
  ['password', 'password', ['password'], 'put-503'],
  ['login', 'logout', ['login'], 'delayed-session'],
  ['login', 'logout', ['login'], 'no-channel'],
  ['login', 'logout', ['login'], 'no-indexeddb'],
  ['login', 'logout', ['login'], 'both-disabled'],
  ['logout', 'password', ['logout'], 'legacy-session'],
  ['login', 'password', ['login'], 'delayed-session'],
  ['login', 'refresh', ['login'], 'delayed-session'],
  ['logout', 'password', ['logout'], 'delayed-session'],
  ['password', 'password', ['password'], 'completion-failed'],
  ['login', 'logout', ['login'], 'consent-failed'],
  ['login', 'logout', ['login'], 'token-failed'],
]) {
  test(
    `관리자 쿠키 경합 - ${first} → ${second}${fault ? ' / ' + fault : ''}`,
    { timeout: 10000 },
    async (t) => {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      t.after(() => ctx.close());
      const tabs = [await ctx.newPage(), await ctx.newPage()];
      const calls = [];
      const cookies = [];
      const loginScreen = fault?.startsWith('login-screen');
      const refreshedToken = jwt(fault === 'login-screen-same-token' ? 1 : 2);
      const draftTargets = [];
      const passwordTargets = [];
      const gate = signal();
      const entered = signal();
      const paths = {
        '/auth/user/': 'password',
        '/auth/user/login': 'login',
        '/auth/user/logout': 'logout',
        '/auth/user/refresh': 'refresh',
      };
      await ctx.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname;
        if (path === '/')
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html>',
          });
        if (path === '/auth/user/find/club')
          return route.fulfill({ json: { data: { clubId } } });
        if (path === '/draft') {
          draftTargets.push(req.headers().authorization);
          return route.fulfill({
            status: draftTargets.length === 1 ? 401 : 200,
            json: {},
          });
        }
        const action =
          first === 'expired' && !calls.length && path === '/auth/user/'
            ? 'expired'
            : paths[path];
        if (!action) return route.abort();
        if (action === 'password' || action === 'expired')
          passwordTargets.push(req.headers().authorization);
        calls.push(action);
        cookies.push(await req.headerValue('cookie'));
        if (calls.length === 1) {
          entered.resolve();
          await gate.promise;
        }
        if (action === 'expired')
          return route.fulfill({ status: 401, json: {} });
        if (fault === 'refresh-503' && action === 'refresh')
          return route.fulfill({ status: 503, json: {} });
        if (fault?.startsWith('put-') && calls.length === 1)
          return route.fulfill({ status: Number(fault.slice(4)), json: {} });
        const cookie = action === 'logout' ? '; Max-Age=0' : action;
        const data =
          action === 'login'
            ? {
                accessToken: 'mock-B',
                clubId: 'b'.repeat(24),
                allowedPersonalInformation: fault !== 'consent-failed',
              }
            : { accessToken: refreshedToken };
        return route.fulfill({
          headers: {
            'set-cookie':
              'refreshToken=' + cookie + '; Secure; HttpOnly; Path=/',
          },
          json: { data },
        });
      });
      for (const [index, tab] of tabs.entries()) {
        await tab.goto(origin);
        if (!index)
          await tab.evaluate(
            ({ initial, legacy }) => {
              localStorage.setItem('accessToken', initial);
              if (!legacy)
                localStorage.setItem('adminSessionEpoch', crypto.randomUUID());
            },
            {
              initial: jwt(1),
              legacy:
                fault === 'legacy-session' || fault === 'login-screen-legacy',
            },
          );
        await tab.addScriptTag({ content: bundle });
        // 이미 열려 있던 로그인 화면은 다른 탭의 동아리 소유자를 확인하지 않았다.
        if (loginScreen && index === 1) continue;
        await tab.evaluate(
          (id) => window.api.confirmOwner(window.api.sessionRevision(), id),
          clubId,
        );
      }
      const checkRejection =
        fault?.startsWith('put-') || fault === 'refresh-503';
      const run = (tab, action) =>
        tab.evaluate(
          async ({ action, clubId, checkRejection, loginScreen }) => {
            const api = window.api;
            const revision = api.sessionRevision();
            try {
              if (action === 'login') await api.login('sample', 'sample');
              else if (action === 'logout') await api.logout(revision);
              else if (action === 'refresh')
                await api.secureFetch('/draft', {
                  method: 'PATCH',
                  expectedClubId: clubId,
                  body: '{}',
                });
              else await api.changePassword({ password: 'sample' }, revision);
              return 'ok';
            } catch (error) {
              if (action === 'login' && loginScreen) return error.message;
              if (checkRejection && action === 'password') return error.message;
              return 'blocked';
            }
          },
          { action, clubId, checkRejection, loginScreen },
        );
      const partial = fault === 'consent-failed' || fault === 'token-failed';
      if (fault?.endsWith('-failed')) {
        await tabs[0].evaluate((mode) => {
          const set = Storage.prototype.setItem;
          let writes = 0;
          localStorage.setItem('hasConsentedPersonalInfo', 'true');
          Storage.prototype.setItem = function (key, value) {
            if (
              (mode === 'consent-failed' &&
                key === 'hasConsentedPersonalInfo') ||
              (mode === 'token-failed' && key === 'accessToken') ||
              (mode === 'completion-failed' &&
                key === 'adminPasswordChange' &&
                ++writes === 2)
            )
              throw new DOMException('quota', 'QuotaExceededError');
            set.call(this, key, value);
          };
        }, fault);
      } else if (fault && !checkRejection && !loginScreen) {
        await tabs[1].evaluate((mode) => {
          if (mode === 'no-channel' || mode === 'both-disabled')
            delete window.BroadcastChannel;
          if (mode === 'no-indexeddb' || mode === 'both-disabled')
            Object.defineProperty(window, 'indexedDB', { value: undefined });
          const read = Storage.prototype.getItem;
          const old = new Map(
            ['accessToken', 'adminSessionEpoch', 'adminTokenRotation'].map(
              (k) => [k, localStorage.getItem(k)],
            ),
          );
          let stale = true;
          Storage.prototype.getItem = function (k) {
            return stale && old.has(k) ? old.get(k) : read.call(this, k);
          };
          const listen = window.addEventListener.bind(window);
          window.addEventListener = (type, listener, ...args) =>
            type === 'storage'
              ? listen(
                  type,
                  (event) => setTimeout(() => listener(event), 200),
                  ...args,
                )
              : listen(type, listener, ...args);
          window.api.subscribeSession(() => {});
          const request = navigator.locks.request.bind(navigator.locks);
          navigator.locks.request = (...args) => {
            const run = args.pop();
            return request(...args, (held) => {
              setTimeout(() => {
                stale = false;
              }, 150);
              return run(held);
            });
          };
        }, fault);
      }
      const one = run(tabs[0], first);
      await entered.promise;
      const two = run(tabs[1], second);
      try {
        await tabs[0].waitForFunction(
          async () =>
            (await navigator.locks.query()).pending.some(
              (lock) => lock.name === 'moadong-admin-refresh',
            ),
          null,
          { timeout: 3000 },
        );
        assert.deepEqual(calls, [first]);
      } finally {
        gate.resolve();
      }
      const result = await Promise.all([one, two]);
      assert.deepEqual(calls, expected);
      if (loginScreen && expected.length === 1) {
        assert.equal(result[0], 'ok');
        if (first === 'refresh') {
          assert.equal(
            result[1],
            '로그인 상태가 변경됐어요. 다시 로그인해 주세요.',
          );
          assert.deepEqual(draftTargets, [
            'Bearer ' + jwt(1),
            'Bearer ' + refreshedToken,
          ]);
          assert.equal(
            await tabs[1].evaluate(() => localStorage.getItem('accessToken')),
            refreshedToken,
          );
          assert.equal(await run(tabs[1], 'login'), 'ok');
          assert.deepEqual(calls, ['refresh', 'login']);
          assert.equal(cookies[1], 'refreshToken=refresh');
        } else {
          assert.match(result[1], /계정이 변경/);
          const active = await tabs[1].evaluate(() =>
            localStorage.getItem('accessToken'),
          );
          assert.equal(active, first === 'login' ? 'mock-B' : null);
        }
        return;
      }
      if (checkRejection) {
        assert.notEqual(result[0], 'ok');
        const uncertain = fault === 'put-503';
        assert.match(result[1], uncertain ? /다시 로그인/ : /다른 요청/);
        const retry = await run(tabs[1], 'password');
        if (uncertain) assert.match(retry, /다시 로그인/);
        else assert.equal(retry, 'ok');
        assert.deepEqual(
          calls,
          uncertain ? expected : [...expected, 'password'],
        );
        return;
      }
      if (partial) {
        assert.deepEqual(result, ['blocked', 'blocked']);
        assert.equal(
          await tabs[0].evaluate(
            () =>
              !localStorage.getItem('accessToken') &&
              localStorage.getItem('hasConsentedPersonalInfo') !== 'true',
          ),
          true,
        );
        return;
      }
      if (fault === 'completion-failed') {
        assert.equal(await run(tabs[1], 'password'), 'blocked');
        assert.deepEqual(calls, ['password']);
      }
      const resumed = first === 'expired' && second === 'refresh';
      assert.equal(
        result[0],
        first === 'expired' && !resumed ? 'blocked' : 'ok',
      );
      assert.equal(result[1], expected.length > 1 ? 'ok' : 'blocked');
      if (resumed) {
        assert.deepEqual(passwordTargets, [
          'Bearer ' + jwt(1),
          'Bearer ' + jwt(2),
        ]);
        assert.equal(cookies[2], 'refreshToken=refresh');
      }
      if (expected.length === 2 && first !== 'expired')
        assert.equal(cookies[1], 'refreshToken=' + first);
      const last = expected.at(-1);
      const cookie = (await ctx.cookies(origin)).find(
        (c) => c.name === 'refreshToken',
      );
      assert.equal(cookie?.value, last === 'logout' ? undefined : last);
      const access = await tabs[fault ? 0 : 1].evaluate(() =>
        localStorage.getItem('accessToken'),
      );
      assert.equal(
        access,
        last === 'logout'
          ? null
          : last === 'login'
            ? 'mock-B'
            : jwt(expected.includes('refresh') ? 2 : 1),
      );
      if (second === 'refresh' && expected.length === 1)
        assert.deepEqual(draftTargets, ['Bearer ' + jwt(1)]);
      if (expected.includes('refresh'))
        assert.deepEqual(draftTargets, [
          'Bearer ' + jwt(1),
          'Bearer ' + refreshedToken,
        ]);
    },
  );
}
