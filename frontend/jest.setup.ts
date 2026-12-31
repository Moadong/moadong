import fetchMock from 'jest-fetch-mock';

fetchMock.enableMocks();

// 공통 세션 모듈도 API 주소를 정적으로 참조한다. 테스트에서는 Vite 환경을 읽지 않는다.
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
