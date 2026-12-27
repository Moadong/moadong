import mixpanel from 'mixpanel-browser';
import { USER_EVENT } from '@/constants/eventName';
import {
  assignVariant,
  getVariant,
  resetExposureForTest,
  trackExposure,
  type Experiment,
} from './experiment';

jest.mock('mixpanel-browser', () => ({
  get_distinct_id: jest.fn(),
  register: jest.fn(),
  track: jest.fn(),
}));

const mockedMixpanel = mixpanel as jest.Mocked<typeof mixpanel>;

const TWO_ARMS: Experiment<'control' | 'treatment'> = {
  key: 'test_two_arms',
  variants: ['control', 'treatment'],
};

const OTHER_TWO_ARMS: Experiment<'control' | 'treatment'> = {
  key: 'test_other_two_arms',
  variants: ['control', 'treatment'],
};

const sequentialIds = (count: number) =>
  Array.from({ length: count }, (_, i) => `user:${i}`);

describe('assignVariant', () => {
  it('같은 사용자는 몇 번을 물어도 같은 그룹이다', () => {
    const first = assignVariant(TWO_ARMS, 'device-abc');
    for (let i = 0; i < 5; i += 1) {
      expect(assignVariant(TWO_ARMS, 'device-abc')).toBe(first);
    }
  });

  it('순차 번호처럼 규칙적인 id에서도 반반에 가깝게 나뉜다', () => {
    const ids = sequentialIds(10_000);
    const treatment = ids.filter(
      (id) => assignVariant(TWO_ARMS, id) === 'treatment',
    ).length;
    expect(treatment / ids.length).toBeGreaterThan(0.48);
    expect(treatment / ids.length).toBeLessThan(0.52);
  });

  it('실제 id 모양(웹 익명 $device:, 앱 session_id)에서도 반반에 가깝게 나뉜다', () => {
    const ids = Array.from({ length: 5_000 }, (_, i) => [
      `$device:${(0x19b2c3d4 + i * 7919).toString(16)}-4a1b-8c2d-${i.toString(16).padStart(12, '0')}`,
      `moadong_${(1_765_000_000_000 + i * 60_000).toString(36)}_${(i * 2_654_435_761).toString(36).slice(-9)}`,
    ]).flat();
    const treatment = ids.filter(
      (id) => assignVariant(TWO_ARMS, id) === 'treatment',
    ).length;
    expect(treatment / ids.length).toBeGreaterThan(0.48);
    expect(treatment / ids.length).toBeLessThan(0.52);
  });

  it('세 그룹 실험도 고르게 나뉜다', () => {
    const threeArms: Experiment<'a' | 'b' | 'c'> = {
      key: 'test_three_arms',
      variants: ['a', 'b', 'c'],
    };
    const ids = sequentialIds(9_000);
    const counts = { a: 0, b: 0, c: 0 };
    ids.forEach((id) => {
      counts[assignVariant(threeArms, id)] += 1;
    });
    Object.values(counts).forEach((count) => {
      expect(count / ids.length).toBeGreaterThan(0.31);
      expect(count / ids.length).toBeLessThan(0.36);
    });
  });

  it('실험이 다르면 배정이 서로 독립이다 (한 실험의 treatment가 다른 실험에서 반반으로 갈린다)', () => {
    const treatedInFirst = sequentialIds(10_000).filter(
      (id) => assignVariant(TWO_ARMS, id) === 'treatment',
    );
    const alsoTreatedInSecond = treatedInFirst.filter(
      (id) => assignVariant(OTHER_TWO_ARMS, id) === 'treatment',
    ).length;
    expect(alsoTreatedInSecond / treatedInFirst.length).toBeGreaterThan(0.47);
    expect(alsoTreatedInSecond / treatedInFirst.length).toBeLessThan(0.53);
  });
});

describe('getVariant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Mixpanel distinct_id로 그룹을 정한다', () => {
    mockedMixpanel.get_distinct_id.mockReturnValue('device-abc');
    expect(getVariant(TWO_ARMS)).toBe(assignVariant(TWO_ARMS, 'device-abc'));
  });

  it('distinct_id가 비어 있으면 실험에서 뺀다', () => {
    mockedMixpanel.get_distinct_id.mockReturnValue('');
    expect(getVariant(TWO_ARMS)).toBeNull();
  });

  it('Mixpanel이 초기화되지 않아 distinct_id를 못 읽으면 실험에서 뺀다', () => {
    mockedMixpanel.get_distinct_id.mockImplementation(() => {
      throw new TypeError('mixpanel not initialized');
    });
    expect(getVariant(TWO_ARMS)).toBeNull();
  });
});

describe('trackExposure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetExposureForTest();
  });

  it('그룹을 super property로 등록한 뒤 Mixpanel 실험 노출 이벤트를 보낸다', () => {
    trackExposure(TWO_ARMS, 'treatment');

    expect(mockedMixpanel.register).toHaveBeenCalledWith({
      test_two_arms: 'treatment',
    });
    expect(mockedMixpanel.track).toHaveBeenCalledWith(
      USER_EVENT.EXPERIMENT_STARTED,
      { 'Experiment name': 'test_two_arms', 'Variant name': 'treatment' },
    );
    expect(mockedMixpanel.register.mock.invocationCallOrder[0]).toBeLessThan(
      mockedMixpanel.track.mock.invocationCallOrder[0],
    );
  });

  it('같은 실험은 페이지 로드당 한 번만 보낸다', () => {
    trackExposure(TWO_ARMS, 'treatment');
    trackExposure(TWO_ARMS, 'treatment');

    expect(mockedMixpanel.track).toHaveBeenCalledTimes(1);
  });

  it('실험이 다르면 각각 보낸다', () => {
    trackExposure(TWO_ARMS, 'control');
    trackExposure(OTHER_TWO_ARMS, 'treatment');

    expect(mockedMixpanel.track).toHaveBeenCalledTimes(2);
  });

  it('Mixpanel 호출이 실패해도 화면을 깨뜨리지 않는다', () => {
    mockedMixpanel.track.mockImplementation(() => {
      throw new Error('blocked');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    expect(() => trackExposure(TWO_ARMS, 'control')).not.toThrow();

    warn.mockRestore();
  });
});
