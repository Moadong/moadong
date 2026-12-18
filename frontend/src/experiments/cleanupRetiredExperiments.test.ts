import mixpanel from 'mixpanel-browser';
import { cleanupRetiredExperiments } from './cleanupRetiredExperiments';

jest.mock('mixpanel-browser', () => ({
  unregister: jest.fn(),
}));

const mockedMixpanel = mixpanel as jest.Mocked<typeof mixpanel>;

describe('cleanupRetiredExperiments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('끝난 실험의 super property와 옛 배정 저장소를 지운다', () => {
    localStorage.setItem('moadong_experiments', '{}');

    cleanupRetiredExperiments();

    expect(mockedMixpanel.unregister).toHaveBeenCalledWith('main_redesign');
    expect(localStorage.getItem('moadong_experiments')).toBeNull();
  });

  it('Mixpanel이 초기화되지 않아 unregister가 던져도 앱 시작을 막지 않는다', () => {
    mockedMixpanel.unregister.mockImplementation(() => {
      throw new TypeError(
        "Cannot read properties of undefined (reading 'before_unregister')",
      );
    });

    expect(() => cleanupRetiredExperiments()).not.toThrow();
  });
});
