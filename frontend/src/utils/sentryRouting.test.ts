import { getSentryEnvironment } from './sentryRouting';

describe('sentryRouting', () => {
  it.each([
    ['www.moadong.com', 'production'],
    ['localhost', 'development'],
    ['moadong-git-feature-x-moadongs-projects.vercel.app', 'preview'],
    ['moadong.com', 'preview'],
  ])('%s의 environment는 %s다', (hostname, environment) => {
    expect(getSentryEnvironment(hostname)).toBe(environment);
  });
});
