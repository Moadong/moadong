import mixpanel from 'mixpanel-browser';
import { DIAGNOSTIC_EVENT } from '@/constants/eventName';
import { runFlagDeliveryCheck } from './flagDeliveryCheck';

jest.mock('mixpanel-browser', () => ({
  flags: { get_variant: jest.fn() },
  get_distinct_id: jest.fn(),
  track: jest.fn(),
}));

const mockedMixpanel = mixpanel as jest.Mocked<typeof mixpanel> & {
  flags: { get_variant: jest.Mock };
};

/** 기록한 이벤트 속성 */
const trackedProperties = () =>
  mockedMixpanel.track.mock.calls[0]?.[1] as Record<string, unknown>;

describe('runFlagDeliveryCheck', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedMixpanel.get_distinct_id.mockReturnValue('moadong_abc_123');
  });

  it('네트워크로 받은 variant와 기다린 시간을 기록한다', async () => {
    mockedMixpanel.flags.get_variant.mockResolvedValue({
      key: 'On',
      value: true,
      variant_source: 'network',
    });

    await runFlagDeliveryCheck();

    expect(mockedMixpanel.flags.get_variant).toHaveBeenCalledWith(
      'flag_delivery_check',
      { key: 'fallback', value: null },
    );
    expect(mockedMixpanel.track).toHaveBeenCalledWith(
      DIAGNOSTIC_EVENT.FLAG_DELIVERY_CHECKED,
      expect.objectContaining({
        flag_key: 'flag_delivery_check',
        variant: 'On',
        variant_source: 'network',
        persisted_age_ms: undefined,
        wait_ms: expect.any(Number),
        ready_ms: expect.any(Number),
        is_identified: true,
      }),
    );
  });

  it('저장된 variant면 저장된 지 얼마나 됐는지 남긴다', async () => {
    mockedMixpanel.flags.get_variant.mockResolvedValue({
      key: 'Off',
      value: false,
      variant_source: 'persistence',
      persisted_at_in_ms: Date.now() - 60_000,
    });

    await runFlagDeliveryCheck();

    const properties = trackedProperties();
    expect(properties.variant_source).toBe('persistence');
    expect(properties.persisted_age_ms).toBeGreaterThanOrEqual(60_000);
  });

  it('못 받으면 fallback 사유를 남긴다', async () => {
    mockedMixpanel.flags.get_variant.mockResolvedValue({
      key: 'fallback',
      value: null,
      variant_source: 'fallback',
      fallback_reason: 'BACKEND_ERROR',
    });

    await runFlagDeliveryCheck();

    expect(mockedMixpanel.track).toHaveBeenCalledWith(
      DIAGNOSTIC_EVENT.FLAG_DELIVERY_CHECKED,
      expect.objectContaining({
        variant: 'fallback',
        variant_source: 'fallback',
        fallback_reason: 'BACKEND_ERROR',
      }),
    );
  });

  it('익명 웹 사용자는 is_identified가 false다', async () => {
    mockedMixpanel.get_distinct_id.mockReturnValue('$device:abc');
    mockedMixpanel.flags.get_variant.mockResolvedValue({
      key: 'On',
      value: true,
      variant_source: 'network',
    });

    await runFlagDeliveryCheck();

    const properties = trackedProperties();
    expect(properties.is_identified).toBe(false);
  });

  it('Mixpanel이 초기화되지 않았으면 아무것도 보내지 않는다', async () => {
    const { flags } = mockedMixpanel;
    (mockedMixpanel as { flags?: unknown }).flags = undefined;

    try {
      await runFlagDeliveryCheck();
      expect(mockedMixpanel.track).not.toHaveBeenCalled();
    } finally {
      mockedMixpanel.flags = flags;
    }
  });

  it('측정이 실패해도 던지지 않는다', async () => {
    mockedMixpanel.flags.get_variant.mockRejectedValue(new Error('blocked'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(runFlagDeliveryCheck()).resolves.toBeUndefined();

    warn.mockRestore();
  });
});
