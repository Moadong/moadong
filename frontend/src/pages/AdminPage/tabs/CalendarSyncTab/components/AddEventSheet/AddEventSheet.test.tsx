import '@testing-library/jest-dom';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AddEventSheet from './AddEventSheet';

const mockCreateEvent = jest.fn();

jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());

// apis 체인이 import.meta.env를 써서 ts-jest에서 파싱되지 않아 훅만 대체한다
jest.mock('@/hooks/Queries/useCustomCalendarEvents', () => ({
  useCreateCustomCalendarEvent: () => ({
    mutate: mockCreateEvent,
    isPending: false,
  }),
}));

// 연동 패널도 같은 apis 체인을 타므로 통째로 대체한다 (반복 탭 검증과 무관)
jest.mock('../CalendarLinkPanel/CalendarLinkPanel', () => ({
  __esModule: true,
  default: () => null,
}));

/** 시트가 Portal로 그려지고, 닫힐 때 부르는 scrollTo는 jsdom에 없다 */
window.scrollTo = jest.fn();

beforeEach(() => {
  mockCreateEvent.mockClear();
  const root = document.createElement('div');
  root.id = 'modal-root';
  document.body.appendChild(root);
});

afterEach(() => {
  document.getElementById('modal-root')?.remove();
});

const renderSheet = (onClose = jest.fn()) => {
  render(<AddEventSheet isOpen onClose={onClose} initialDate='2026-03-10' />);
  return onClose;
};

const openWeeklyDropdown = () => {
  // CalendarBoard처럼 취소 시 시트를 제거해 초안 유실까지 검증한다.
  const Calendar = () => {
    const [open, setOpen] = useState(true);
    return open ? (
      <AddEventSheet
        isOpen
        onClose={() => setOpen(false)}
        initialDate='2027-03-08'
      />
    ) : null;
  };
  render(<Calendar />);
  fireEvent.change(screen.getByPlaceholderText('제목'), {
    target: { value: '운영진 회의' },
  });
  fireEvent.click(screen.getByRole('tab', { name: '반복' }));
  fireEvent.click(screen.getByRole('button', { name: '월' }));
  const trigger = screen.getByRole('button', { name: /매주/ });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
};

describe('AddEventSheet 반복 탭', () => {
  it('시작/종료 날짜를 각각 시트에서 정한다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));

    // 날짜는 행을 눌러 정하므로 인라인 캘린더는 없다
    expect(screen.getByText('시작 날짜')).toBeInTheDocument();
    expect(screen.queryByText('16')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 10일/ }));
    fireEvent.click(screen.getByText('16'));

    expect(screen.queryByText('16')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /2026년 3월 16일/ }),
    ).toBeInTheDocument();
  });

  it('종료 날짜는 지정 후 다시 없음으로 되돌릴 수 있다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));

    fireEvent.click(screen.getByRole('button', { name: /없음/ }));
    fireEvent.click(screen.getByText('20'));
    expect(
      screen.getByRole('button', { name: /2026년 3월 20일/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 20일/ }));
    fireEvent.click(screen.getByRole('button', { name: '종료 날짜 지우기' }));
    expect(screen.getByRole('button', { name: /없음/ })).toBeInTheDocument();
  });

  // 날짜 시트가 바깥 시트 위에 겹쳐 열리므로, 안쪽만 닫혀도 배경은 잠겨 있어야 한다
  it('날짜 시트를 닫아도 배경 스크롤 잠금이 풀리지 않는다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));

    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 10일/ }));
    fireEvent.click(screen.getByText('16'));

    expect(document.body.style.position).toBe('fixed');
  });

  // ESC 한 번에 날짜 시트와 일정 시트가 같이 닫히면 안 된다
  it('날짜 시트가 열려 있으면 ESC가 날짜 시트만 닫는다', () => {
    const onClose = renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));
    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 10일/ }));
    expect(screen.getByText('16')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });

    expect(screen.queryByText('16')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(['버튼', '옵션'])(
    '반복 유형 %s에서 첫 ESC는 목록만 닫고 다음 ESC는 일정 시트를 닫는다',
    (focusTarget) => {
      const trigger = openWeeklyDropdown();
      const option = screen.getByRole('option', { name: '매월' });
      const target = focusTarget === '옵션' ? option : trigger;
      target.focus();

      fireEvent.keyDown(target, { key: 'Escape' });

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(screen.getByPlaceholderText('제목')).toHaveValue('운영진 회의');
      expect(mockCreateEvent).not.toHaveBeenCalled();
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).toHaveTextContent('매주');
      expect(screen.getByRole('button', { name: '월' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(
        screen.getByRole('button', { name: /2027년 3월 8일/ }),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: /종료 기간 없음/ }),
      ).toBeVisible();

      fireEvent.keyDown(trigger, { key: 'Escape' });
      expect(screen.queryByPlaceholderText('제목')).not.toBeInTheDocument();
    },
  );

  it('반복 목록을 ESC로 닫고 저장하면 입력한 주간 일정만 한 번 요청한다', () => {
    const trigger = openWeeklyDropdown();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(mockCreateEvent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '저장하기' }));

    expect(mockCreateEvent).toHaveBeenCalledTimes(1);
    expect(mockCreateEvent.mock.calls[0][0]).toMatchObject({
      title: '운영진 회의',
      eventType: 'RECURRING',
      start: '2027-03-08',
      recurrence: { frequency: 'WEEKLY', weekdays: [1] },
    });
  });

  it('종료 날짜 시트에서 시작일과 그 이전은 고를 수 없다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));
    fireEvent.click(screen.getByRole('button', { name: /없음/ }));

    // 시작일이 3월 10일이므로 10일과 그 이전은 비활성
    expect(screen.getByText('9').closest('button')).toBeDisabled();
    expect(screen.getByText('10').closest('button')).toBeDisabled();
    expect(screen.getByText('11').closest('button')).toBeEnabled();
  });

  it('종료 날짜보다 늦은 시작 날짜를 고르면 종료는 없음으로 돌아간다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));

    fireEvent.click(screen.getByRole('button', { name: /없음/ }));
    fireEvent.click(screen.getByText('15'));
    expect(
      screen.getByRole('button', { name: /2026년 3월 15일/ }),
    ).toBeInTheDocument();

    // 시작을 종료보다 뒤로 옮기면 뒤집힌 기간이 남지 않아야 한다
    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 10일/ }));
    fireEvent.click(screen.getByText('20'));

    expect(
      screen.getByRole('button', { name: /2026년 3월 20일/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /없음/ })).toBeInTheDocument();
  });

  it('지울 종료 날짜가 없으면 지우기 버튼이 비활성이다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));
    fireEvent.click(screen.getByRole('button', { name: /없음/ }));

    expect(
      screen.getByRole('button', { name: '종료 날짜 지우기' }),
    ).toBeDisabled();

    fireEvent.click(screen.getByText('20'));
    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 20일/ }));

    expect(
      screen.getByRole('button', { name: '종료 날짜 지우기' }),
    ).toBeEnabled();
  });

  it('시작 날짜 시트에는 종료 날짜 지우기 버튼이 없다', () => {
    renderSheet();
    fireEvent.click(screen.getByRole('tab', { name: '반복' }));

    fireEvent.click(screen.getByRole('button', { name: /2026년 3월 10일/ }));
    expect(
      screen.queryByRole('button', { name: '종료 날짜 지우기' }),
    ).not.toBeInTheDocument();
  });
});
