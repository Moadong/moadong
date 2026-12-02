import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { USER_EVENT } from '@/constants/eventName';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { theme } from '@/styles/theme';
import ClubTypePage from './ClubTypePage';

// 결과 화면의 추천 동아리는 이 테스트 범위 밖이다
jest.mock(
  '@/pages/PeacePage/components/RecommendedClubs/RecommendedClubs',
  () => ({ __esModule: true, default: () => null }),
);

const mockTrack = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrack,
}));
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockShare = jest.fn();
jest.mock('@/hooks/useShare', () => ({
  __esModule: true,
  default: () => ({ handleShare: mockShare }),
}));

const LocationProbe = () => {
  const { search } = useLocation();
  return <output data-testid='search'>{search}</output>;
};

const renderPage = (entry = '/club-type') =>
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route
            path='/club-type'
            element={
              <>
                <ClubTypePage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );

const option = (label: RegExp) => screen.getByRole('button', { name: label });

// 꾸미기 아이템은 localStorage에 남으므로 테스트끼리 섞이지 않게 비운다
beforeEach(() => {
  localStorage.clear();
});

describe('ClubTypePage 문항 넘기기', () => {
  it('이전 문항으로 돌아가면 전에 고른 칸이 칠해진 채로 보이고, 답을 바꿀 수 있다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    await user.click(option(/취미 얘기로/));
    await screen.findByText('조별과제 단톡방이 조용해요');

    await user.click(screen.getByRole('button', { name: '이전 문항' }));

    expect(option(/취미 얘기로/)).toHaveAttribute('aria-pressed', 'true');
    expect(option(/조용히 앉아서/)).toHaveAttribute('aria-pressed', 'false');

    await user.click(option(/조용히 앉아서/));
    await screen.findByText('조별과제 단톡방이 조용해요');
    await user.click(screen.getByRole('button', { name: '이전 문항' }));

    expect(option(/조용히 앉아서/)).toHaveAttribute('aria-pressed', 'true');
    expect(option(/취미 얘기로/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('칸을 칠하는 동안에는 이전 문항으로 돌아갈 수 없다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));
    await user.click(option(/취미 얘기로/));
    await screen.findByText('조별과제 단톡방이 조용해요');

    await user.click(option(/자료조사/));

    expect(screen.getByRole('button', { name: '이전 문항' })).toBeDisabled();
  });

  it('돌아가서 답을 바꿔도 마지막 문항까지 풀면 바꾼 답으로 결과 링크를 만든다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    // Q1에서 2번째 보기를 고른 뒤 돌아가 1번째로 바꾼다
    await user.click(option(/취미 얘기로/));
    await screen.findByText('조별과제 단톡방이 조용해요');
    await user.click(screen.getByRole('button', { name: '이전 문항' }));
    await user.click(option(/조용히 앉아서/));

    // 나머지 9문항은 모두 첫 번째 보기
    for (let q = 2; q <= 10; q++) {
      await screen.findByText(`Q${q}`);
      await user.click(screen.getAllByRole('button', { pressed: false })[0]);
    }

    // 마지막 칸을 칠한 뒤 잠깐 있다가 이동한다
    await waitFor(() =>
      expect(screen.getByTestId('search')).toHaveTextContent('?a=0000000000'),
    );
  });
});

describe('ClubTypePage 결과', () => {
  beforeEach(() => {
    const modalRoot = document.createElement('div');
    modalRoot.id = 'modal-root';
    document.body.appendChild(modalRoot);
    // 시트가 닫힐 때 스크롤 잠금을 풀며 호출한다. jsdom에는 구현이 없다.
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    document.getElementById('modal-root')?.remove();
  });

  it('부캐 보기를 누르면 부캐 캐릭터의 상세가 열린다', async () => {
    const user = userEvent.setup();
    // 운동이 주캐가 되는 답
    renderPage('/club-type?a=3001012123');

    expect(
      screen.getByRole('heading', { name: /리트리버형/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /부캐 보기/ }));

    // 데스크톱 폭에서는 공용 Modal로 열리는데, 이 Modal에는 아직 role='dialog'가 없다
    const sheet = document.getElementById('modal-root') as HTMLElement;
    expect(
      await within(sheet).findByText('나의 동아리 부캐는'),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByRole('heading', { name: /공작새형/ }),
    ).toBeInTheDocument();
  });
});

describe('ClubTypePage 이벤트', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    const modalRoot = document.createElement('div');
    modalRoot.id = 'modal-root';
    document.body.appendChild(modalRoot);
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    document.getElementById('modal-root')?.remove();
  });

  it('시작과 완료를 club_type으로 보내고, 완료에는 주캐·부캐를 싣는다', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: '시작하기' }));
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_STARTED, {
      quiz: 'club_type',
    });

    for (let q = 1; q <= 10; q++) {
      await screen.findByText(`Q${q}`);
      await user.click(screen.getAllByRole('button', { pressed: false })[0]);
    }

    await waitFor(() =>
      expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_COMPLETED, {
        quiz: 'club_type',
        type: '공연',
        sub: '학술',
      }),
    );
  });

  it('부캐 보기를 누르면 주캐·부캐와 함께 부캐 열기를 보낸다', async () => {
    const user = userEvent.setup();
    renderPage('/club-type?a=3001012123');

    await user.click(screen.getByRole('button', { name: /부캐 보기/ }));

    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_SUB_TYPE_OPENED, {
      quiz: 'club_type',
      type: '운동',
      sub: '공연',
    });
  });

  it('부캐 보기를 처음 열 때 부캐 배지를 열어 입히고, 열림은 다시 와도 한 번만 보낸다', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPage('/club-type?a=3001012123');

    expect(
      screen.queryByRole('button', { name: /부캐 배지/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('부캐 보기를 누르면 열려요')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /부캐 보기/ }));

    expect(screen.getByRole('button', { name: /부캐 배지/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_ITEM_UNLOCKED, {
      quiz: 'club_type',
      item_id: 'badge',
      type: '운동',
    });

    // 새로고침처럼 다시 그려서 한 번 더 연다
    unmount();
    renderPage('/club-type?a=3001012123');
    await user.click(screen.getByRole('button', { name: /부캐 보기/ }));

    const unlockCalls = mockTrack.mock.calls.filter(
      ([event]) => event === USER_EVENT.QUIZ_ITEM_UNLOCKED,
    );
    expect(unlockCalls).toHaveLength(1);
  });

  it('열린 아이템을 누르면 벗기고 착용 이벤트를 is_equipped와 함께 보낸다', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      STORAGE_KEYS.CLUB_TYPE_CLOSET,
      JSON.stringify({ unlocked: ['cap'], equipped: ['cap'] }),
    );
    renderPage('/club-type?a=3001012123');

    const cap = screen.getByRole('button', { name: /학사모/ });
    await user.click(cap);

    expect(cap).toHaveAttribute('aria-pressed', 'false');
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_ITEM_EQUIPPED, {
      quiz: 'club_type',
      item_id: 'cap',
      type: '운동',
      is_equipped: false,
    });
  });

  it('다시 하기는 시작 화면을 건너뛰므로 다시 하기와 시작을 함께 보낸다', async () => {
    const user = userEvent.setup();
    renderPage('/club-type?a=3001012123');

    await user.click(screen.getByRole('button', { name: '다시 하기' }));

    expect(mockTrack).toHaveBeenCalledWith(
      USER_EVENT.QUIZ_RETRY_BUTTON_CLICKED,
      { quiz: 'club_type', type: '운동' },
    );
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_STARTED, {
      quiz: 'club_type',
    });
    expect(await screen.findByText('Q1')).toBeInTheDocument();
  });

  it('문항에 답할 때마다 문항·보기 번호를 보내고, 돌아와서 바꾼 답은 is_changed로 표시한다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    await user.click(screen.getByRole('button', { name: /취미 얘기로/ }));
    await screen.findByText('Q2');
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_QUESTION_ANSWERED, {
      quiz: 'club_type',
      question_number: 1,
      option_number: 2,
      question_text: 'OT 첫날, 처음 보는 동기들 사이에서 나는?',
      option_label: '취미 얘기로 공통점 찾기',
      option_types: ['취미교양'],
      is_changed: false,
    });

    await user.click(screen.getByRole('button', { name: '이전 문항' }));
    await user.click(screen.getAllByRole('button', { pressed: false })[0]);
    await screen.findByText('Q2');
    expect(mockTrack).toHaveBeenLastCalledWith(
      USER_EVENT.QUIZ_QUESTION_ANSWERED,
      expect.objectContaining({
        question_number: 1,
        option_number: 1,
        option_types: ['학술'],
        is_changed: true,
      }),
    );
  });

  it('결과를 공유하면 학사모가 열리고, 처음 입혀 줄 때는 착용 이벤트를 보내지 않는다', async () => {
    const user = userEvent.setup();
    renderPage('/club-type?a=3001012123');

    await user.click(screen.getByRole('button', { name: '결과 공유하기' }));

    expect(mockShare).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /학사모/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_ITEM_UNLOCKED, {
      quiz: 'club_type',
      item_id: 'cap',
      type: '운동',
    });
    expect(mockTrack).not.toHaveBeenCalledWith(
      USER_EVENT.QUIZ_ITEM_EQUIPPED,
      expect.anything(),
    );
  });
});
