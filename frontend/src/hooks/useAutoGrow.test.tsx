import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import useAutoGrow from './useAutoGrow';

type Callback = (entries: { contentRect: { width: number } }[]) => void;

let callback: Callback;
const observe = jest.fn();
const disconnect = jest.fn();

class MockResizeObserver {
  constructor(cb: Callback) {
    callback = cb;
  }
  observe = observe;
  disconnect = disconnect;
}

const AutoGrowTextArea = ({ value }: { value: string }) => {
  const ref = useAutoGrow(value);
  return <textarea ref={ref} value={value} readOnly aria-label='입력' />;
};

const resize = (width: number) => callback([{ contentRect: { width } }]);

describe('useAutoGrow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(window, 'ResizeObserver', {
      configurable: true,
      value: MockResizeObserver,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'ResizeObserver');
  });

  const setup = () => {
    const utils = render(<AutoGrowTextArea value='긴 글' />);
    const textarea = utils.getByLabelText('입력') as HTMLTextAreaElement;
    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      value: 59,
    });
    return { ...utils, textarea };
  };

  it('observe 직후 첫 알림은 너비만 기억하고 높이를 다시 쓰지 않는다', () => {
    const { textarea } = setup();
    textarea.style.height = '20px';

    resize(300);

    expect(textarea.style.height).toBe('20px');
  });

  it('너비가 그대로면(높이 조정으로 생긴 알림) 높이를 다시 쓰지 않는다', () => {
    const { textarea } = setup();
    resize(300); // observe 직후 첫 알림: 너비만 기억한다
    textarea.style.height = '20px';

    resize(300);

    expect(textarea.style.height).toBe('20px');
  });

  it('너비가 바뀌면 scrollHeight로 높이를 다시 맞춘다', () => {
    const { textarea } = setup();
    resize(300);

    resize(299.5);

    expect(textarea.style.height).toBe('59px');
  });

  it('언마운트하면 observer를 끊는다', () => {
    const { unmount } = setup();
    expect(observe).toHaveBeenCalledTimes(1);

    unmount();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

it('별도 측정 중 실제 입력란의 높이와 포커스를 유지하고 줄바꿈과 삭제를 반영한다', () => {
  const Field = ({ value }: { value: string }) => (
    <textarea
      aria-label='본문'
      className='intro-body'
      style={{ width: '312.5px' }}
      rows={2}
      placeholder='안내'
      ref={useAutoGrow(value, 'mirror')}
      value={value}
      readOnly
    />
  );
  const { rerender, getByLabelText } = render(<Field value='소개' />);
  const field = getByLabelText('본문') as HTMLTextAreaElement;
  field.style.height = '722px';
  field.focus();
  let height = 722;
  const changes = new MutationObserver(() => {});
  changes.observe(field, { attributes: true, attributeFilter: ['style'] });
  const getter = jest
    .spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
    .mockImplementation(function (this: HTMLTextAreaElement) {
      expect(this).not.toBe(field);
      expect(this).toHaveAttribute('aria-hidden', 'true');
      expect(this).not.toHaveAttribute('name');
      expect(this.className).toBe(field.className);
      expect(this.style.width).toBe(getComputedStyle(field).width);
      expect(this.placeholder).toBe(field.placeholder);
      expect(this.rows).toBe(2);
      expect(field.style.height).not.toBe('auto');
      return height;
    });
  try {
    for (const [value, next] of [
      ['수정', 722],
      ['추가\n', 746],
      ['', 74],
    ] as const) {
      height = next;
      rerender(<Field value={value} />);
      expect(field.style.height).toBe(next + 'px');
      if (next === 722) expect(changes.takeRecords()).toHaveLength(0);
      expect(field).toHaveFocus();
      expect(document.querySelectorAll('textarea')).toHaveLength(1);
    }
    expect(getter).toHaveBeenCalledTimes(3);
  } finally {
    getter.mockRestore();
    changes.disconnect();
  }
});
