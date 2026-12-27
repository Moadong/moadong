import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import mixpanel from 'mixpanel-browser';
import { USER_EVENT } from '@/constants/eventName';
import {
  assignVariant,
  resetExposureForTest,
  type Experiment,
} from './experiment';
import useExperimentExposure from './useExperimentExposure';

jest.mock('mixpanel-browser', () => ({
  get_distinct_id: jest.fn(),
  register: jest.fn(),
  track: jest.fn(),
}));

const mockedMixpanel = mixpanel as jest.Mocked<typeof mixpanel>;

const EXPERIMENT: Experiment<'control' | 'treatment'> = {
  key: 'test_exposure',
  variants: ['control', 'treatment'],
};

/** 화면에 들어왔다고 알려 줄 때까지 아무것도 하지 않는 IntersectionObserver */
let triggerIntersect: (isIntersecting: boolean) => void = () => {};
const observe = jest.fn();
const disconnect = jest.fn();
const mockIntersectionObserver = () => {
  window.IntersectionObserver = jest.fn().mockImplementation((callback) => {
    triggerIntersect = (isIntersecting) => callback([{ isIntersecting }]);
    return { observe, disconnect };
  }) as unknown as typeof IntersectionObserver;
};

const Probe = ({ enabled }: { enabled: boolean }) => {
  const { variant, exposureRef } = useExperimentExposure(EXPERIMENT, enabled);
  return (
    <section ref={exposureRef} aria-label='실험 영역'>
      {variant ?? '실험 밖'}
    </section>
  );
};

describe('useExperimentExposure', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetExposureForTest();
    mockIntersectionObserver();
    mockedMixpanel.get_distinct_id.mockReturnValue('device-abc');
  });

  it('배정된 그룹을 돌려준다', () => {
    render(<Probe enabled />);
    expect(
      screen.getByText(assignVariant(EXPERIMENT, 'device-abc')),
    ).toBeInTheDocument();
  });

  it('첫 노출 뒤에는 관찰을 멈춘다', () => {
    render(<Probe enabled />);
    act(() => triggerIntersect(true));
    expect(disconnect).toHaveBeenCalled();
  });

  it('화면에서 사라지면 관찰을 멈춘다', () => {
    const { unmount } = render(<Probe enabled />);
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(mockedMixpanel.track).not.toHaveBeenCalled();
  });

  it('영역이 화면에 들어오기 전에는 노출을 보내지 않는다', () => {
    render(<Probe enabled />);
    expect(observe).toHaveBeenCalledWith(screen.getByLabelText('실험 영역'));
    expect(mockedMixpanel.track).not.toHaveBeenCalled();
  });

  it('영역이 화면에 들어오면 노출을 보낸다', () => {
    render(<Probe enabled />);
    act(() => triggerIntersect(true));

    expect(mockedMixpanel.track).toHaveBeenCalledWith(
      USER_EVENT.EXPERIMENT_STARTED,
      {
        'Experiment name': 'test_exposure',
        'Variant name': assignVariant(EXPERIMENT, 'device-abc'),
      },
    );
  });

  it('교차가 끝나는 알림에는 노출을 보내지 않는다', () => {
    render(<Probe enabled />);
    act(() => triggerIntersect(false));
    expect(mockedMixpanel.track).not.toHaveBeenCalled();
  });

  it('대상이 아니면 배정도 노출 측정도 하지 않는다', () => {
    render(<Probe enabled={false} />);

    expect(screen.getByText('실험 밖')).toBeInTheDocument();
    expect(mockedMixpanel.get_distinct_id).not.toHaveBeenCalled();
    expect(window.IntersectionObserver).not.toHaveBeenCalled();
  });

  it('distinct_id를 못 읽으면 실험 밖으로 두고 노출도 보내지 않는다', () => {
    mockedMixpanel.get_distinct_id.mockReturnValue('');
    render(<Probe enabled />);

    expect(screen.getByText('실험 밖')).toBeInTheDocument();
    expect(window.IntersectionObserver).not.toHaveBeenCalled();
  });
});
