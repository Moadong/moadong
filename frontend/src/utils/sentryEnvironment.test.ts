import { getSentryEnvironment } from './sentryEnvironment';

describe('sentryEnvironment', () => {
  it.each([
    ['www.moadong.com', 'production'],
    ['localhost', 'development'],
    ['moadong-git-feature-x-moadongs-projects.vercel.app', 'preview'],
    ['moadong.com', 'preview'],
  ])('%s의 environment는 %s다', (hostname, environment) => {
    expect(getSentryEnvironment(hostname)).toBe(environment);
  });
});
