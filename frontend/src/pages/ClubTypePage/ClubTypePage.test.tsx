import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { USER_EVENT } from '@/constants/eventName';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useSearchStore } from '@/store/useSearchStore';
import { theme } from '@/styles/theme';
import ClubTypePage from './ClubTypePage';
import * as imageExport from './utils/saveClubTypeImage';

jest.mock(
  '@/assets/images/logos/default_profile_image.svg',
  () => 'default.svg',
);
jest.mock('@/assets/images/clubType/crew.webp', () => 'crew.webp');
jest.mock('@/assets/images/clubType/otter.webp', () => 'otter.webp');
jest.mock('@/assets/images/clubType/peacock.webp', () => 'peacock.webp');
jest.mock('@/assets/images/clubType/penguin.webp', () => 'penguin.webp');
jest.mock('@/assets/images/clubType/retriever.webp', () => 'retriever.webp');
jest.mock('@/assets/images/clubType/squirrel.webp', () => 'squirrel.webp');
const mockList = jest.fn();
jest.mock('@/hooks/Queries/useClub', () => ({
  useGetCardList: (args: unknown) => mockList(args),
}));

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
          <Route path='/' element={<p>메인 목록</p>} />
          <Route path='/clubDetail/:name' element={<p>동아리 상세</p>} />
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

beforeEach(() => {
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  mockList.mockReturnValue({ data: { clubs: [] } });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ClubTypePage 문항 넘기기', () => {
  it('이전 문항으로 돌아가면 전에 고른 칸이 칠해진 채로 보이고, 답을 바꿀 수 있다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    await user.click(option(/취향 겹치는/));
    await screen.findByText('조별과제 단톡방이 조용해요');

    await user.click(screen.getByRole('button', { name: '이전 문항' }));

    expect(option(/취향 겹치는/)).toHaveAttribute('aria-pressed', 'true');
    expect(option(/조용히 앉아서/)).toHaveAttribute('aria-pressed', 'false');

    await user.click(option(/조용히 앉아서/));
    await screen.findByText('조별과제 단톡방이 조용해요');
    await user.click(screen.getByRole('button', { name: '이전 문항' }));

    expect(option(/조용히 앉아서/)).toHaveAttribute('aria-pressed', 'true');
    expect(option(/취향 겹치는/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('칸을 칠하는 동안에는 이전 문항으로 돌아갈 수 없다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));
    await user.click(option(/취향 겹치는/));
    await screen.findByText('조별과제 단톡방이 조용해요');

    await user.click(option(/자료조사/));

    expect(screen.getByRole('button', { name: '이전 문항' })).toBeDisabled();
  });

  it('돌아가서 답을 바꿔도 마지막 문항까지 풀면 바꾼 답으로 결과 링크를 만든다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    // Q1에서 2번째 보기를 고른 뒤 돌아가 1번째로 바꾼다
    await user.click(option(/취향 겹치는/));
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
      expect(screen.getByTestId('search')).toHaveTextContent(
        '?a=0000000000&v=3',
      ),
    );
  });
});

describe('ClubTypePage 결과', () => {
  it('시작 전에 우리 학교 동아리를 추천받는다는 점을 안내한다', () => {
    renderPage();
    expect(screen.getByText(/우리 학교 동아리/)).toBeInTheDocument();
  });

  it('추천 목록보다 먼저 공유와 저장을 제공한다', () => {
    renderPage('/club-type?a=0000000000');
    const heading = screen.getByRole('heading', { name: /우리 학교/ });
    for (const action of [option(/결과 공유/), option(/이미지 저장/)]) {
      expect(
        action.compareDocumentPosition(heading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it('친구 추천을 펼친 뒤 클릭한 위치는 전체 목록에서 1부터 센다', async () => {
    const user = userEvent.setup();
    mockList.mockReturnValue({
      data: {
        clubs: Array.from({ length: 4 }, (_, i) => ({
          id: String(i),
          name: '동아리' + i,
          recruitmentStatus: 'OPEN',
        })),
      },
    });
    renderPage('/club-type?friend=공연');
    expect(mockList).toHaveBeenCalledWith(
      expect.objectContaining({ category: '공연' }),
    );
    await user.click(option(/다른 동아리/));
    await user.click(screen.getAllByRole('link')[3]);
    expect(mockTrack).toHaveBeenCalledWith(
      USER_EVENT.RECOMMENDED_CLUB_CLICKED,
      expect.objectContaining({
        result_view: 'friend',
        position: 4,
        recruitment_status: 'OPEN',
      }),
    );
  });
  it('추천이 없을 때 전체 목록으로 이동하면 이전 검색과 분과 필터를 해제한다', async () => {
    const user = userEvent.setup();
    useCategoryStore.getState().setSelectedCategory('학술');
    useSearchStore.getState().setKeyword('코딩');
    renderPage('/club-type?friend=공연');
    const link = screen.getByRole('link', { name: '전체 동아리 둘러보기' });
    expect(link).toHaveAttribute('href', '/');
    await user.click(link);
    expect(screen.getByText('메인 목록')).toBeInTheDocument();
    expect(useCategoryStore.getState().selectedCategory).toBe('all');
    expect(useSearchStore.getState().keyword).toBe('');
  });

  it('기존 결과 링크에서 캐릭터 하나와 추천 영역을 보여 준다', () => {
    renderPage('/club-type?a=3001012123');

    expect(
      screen.getByRole('heading', { name: /리트리버형/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/부캐/)).not.toBeInTheDocument();
    expect(screen.queryByText('내 캐릭터 꾸미기')).not.toBeInTheDocument();
    expect(
      screen.getByText('아직 추천할 동아리가 없어요.'),
    ).toBeInTheDocument();
  });

  it('카드의 소개를 눌러도 상세로 이동하고 추천 클릭을 한 번 기록한다', async () => {
    const user = userEvent.setup();
    mockTrack.mockClear();
    mockList.mockReturnValue({
      data: {
        clubs: [
          {
            id: 'a',
            name: 'A B',
            category: '운동',
            logo: '',
            introduction: '함께하는 첫 활동',
            recruitmentStatus: 'OPEN',
          },
        ],
      },
    });
    renderPage('/club-type?a=3001012123');
    expect(screen.getByRole('presentation')).toHaveAttribute(
      'src',
      'default.svg',
    );
    expect(mockList).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'all' }),
    );
    expect(screen.getByRole('link', { name: /A B/ })).toHaveAttribute(
      'href',
      '/clubDetail/@A%20B',
    );
    await user.click(screen.getByText('함께하는 첫 활동'));
    expect(screen.getByText('동아리 상세')).toBeInTheDocument();
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith(
      USER_EVENT.RECOMMENDED_CLUB_CLICKED,
      {
        quiz: 'club_type',
        type: '운동',
        club_id: 'a',
        club_name: 'A B',
        club_category: '운동',
        result_view: 'own',
        position: 1,
        recruitment_status: 'OPEN',
      },
    );
  });

  it('추천 갱신에 실패해도 이전에 받은 카드와 다시 시도 버튼을 보여 준다', () => {
    mockList.mockReturnValue({
      isError: true,
      data: {
        clubs: [
          {
            id: '1',
            name: '이전 추천',
            category: '운동',
            logo: '',
            recruitmentStatus: 'OPEN',
          },
        ],
      },
    });
    renderPage('/club-type?a=3001012123');
    expect(screen.getByRole('link', { name: /이전 추천/ })).toBeInTheDocument();
    expect(screen.getByText('이전에 불러온 추천이에요.')).toBeInTheDocument();
    expect(option(/다시 시도/)).toBeEnabled();
  });

  it('추천을 불러오지 못하면 다시 시도할 수 있다', async () => {
    const refetch = jest.fn();
    mockList.mockReturnValue({ isError: true, refetch });
    renderPage('/club-type?a=3001012123');
    await userEvent.click(option(/다시 시도/));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('ClubTypePage 이벤트', () => {
  beforeEach(() => {
    mockTrack.mockClear();
  });

  it('시작과 완료를 club_type으로 보내고, 완료에는 결과 유형 하나만 싣는다', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: '시작하기' }));
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_STARTED, {
      quiz: 'club_type',
      source: 'intro',
    });

    for (let q = 1; q <= 10; q++) {
      await screen.findByText(`Q${q}`);
      await user.click(screen.getAllByRole('button', { pressed: false })[0]);
    }

    await waitFor(() =>
      expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_COMPLETED, {
        quiz: 'club_type',
        type: '공연',
      }),
    );
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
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
      source: 'retry',
    });
    expect(await screen.findByText('Q1')).toBeInTheDocument();
  });

  it('문항에 답할 때마다 문항·보기 번호를 보내고, 돌아와서 바꾼 답은 is_changed로 표시한다', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '시작하기' }));

    await user.click(screen.getByRole('button', { name: /취향 겹치는/ }));
    await screen.findByText('Q2');
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_QUESTION_ANSWERED, {
      quiz: 'club_type',
      question_number: 1,
      option_number: 2,
      question_text: 'OT 첫날, 처음 보는 동기들 사이에서 나는?',
      option_label: '옆자리랑 얘기하다가 취향 겹치는 거 찾기',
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

  it('결과 공유 버튼이 공유 창을 요청하고 클릭을 기록한다', async () => {
    const user = userEvent.setup();
    renderPage('/club-type?a=3001012123');

    await user.click(screen.getByRole('button', { name: '결과 공유하기' }));

    expect(mockShare).toHaveBeenCalledWith(
      expect.objectContaining({ title: '나의 동아리 캐릭터 찾기' }),
    );
    expect(mockTrack).toHaveBeenCalledWith(
      USER_EVENT.QUIZ_SHARE_BUTTON_CLICKED,
      { quiz: 'club_type', type: '운동' },
    );
  });
});

describe('동아리 탐색과 공유', () => {
  const result = '/club-type?a=0000000000';
  beforeEach(() => {
    mockTrack.mockClear();
  });
  it('펭귄형도 점수순 세 분과에서 한 곳씩 추천하고 더 보기에서도 순서를 지킨다', async () => {
    const clubs = [
      '공연',
      '학술',
      '봉사',
      '운동',
      '종교',
      '공연',
      '봉사',
      '운동',
    ].map((category, i) => ({
      id: String(i),
      name: '동아리' + i,
      category,
      recruitmentStatus: i < 5 ? 'CLOSED' : 'OPEN',
    }));
    mockList.mockReturnValue({ data: { clubs } });
    renderPage('/club-type?a=3333333333&v=3');
    const names = () =>
      screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')?.slice(-1));
    expect(screen.getByRole('heading', { name: /펭귄형/ })).toBeInTheDocument();
    expect(names()).toEqual(['6', '7', '5']);
    await userEvent.click(option(/다른 동아리/));
    expect(names()).toEqual(['6', '7', '5', '2', '3', '0']);
    await userEvent.click(screen.getAllByRole('link')[1]);
    expect(mockTrack).toHaveBeenCalledWith(
      USER_EVENT.RECOMMENDED_CLUB_CLICKED,
      expect.objectContaining({
        type: '봉사',
        club_category: '운동',
        position: 2,
      }),
    );
  });

  it('상위 세 분과에서 한 곳씩 고른 뒤 모집 중인 동아리를 위에 둔다', () => {
    const clubs = [
      ['봉사', 'CLOSED'],
      ['취미교양', 'CLOSED'],
      ['운동', 'ALWAYS'],
      ['공연', 'OPEN'],
      ['학술', 'OPEN'],
    ].map(([category, recruitmentStatus], i) => ({
      id: String(i),
      name: category,
      category,
      recruitmentStatus,
    }));
    mockList.mockReturnValue({ data: { clubs } });
    // 점수순: 봉사 > 운동 > 공연
    renderPage('/club-type?a=3333333333&v=3');
    expect(
      screen
        .getAllByRole('link')
        .map((link) => decodeURI(link.getAttribute('href')!)),
    ).toEqual(['/clubDetail/@운동', '/clubDetail/@공연', '/clubDetail/@봉사']);
  });

  it('유형에 맞는 캐릭터와 이름을 보여 주고 카드마다 상세로 가는 버튼을 둔다', () => {
    mockList.mockReturnValue({
      data: {
        clubs: [
          {
            id: '1',
            name: '바구니',
            category: '운동',
            recruitmentStatus: 'OPEN',
          },
        ],
      },
    });
    renderPage('/club-type?a=3333333333&v=3');
    expect(screen.getByRole('img', { name: /펭귄/ })).toHaveAttribute(
      'src',
      'penguin.webp',
    );
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: '옆자리부터 챙기는 다정한 펭귄형',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /바구니/ })).toHaveTextContent(
      '보러 가기',
    );
  });

  it('상위 분과에 동아리가 없으면 다음 순위 분과를 먼저 보여 준다', () => {
    const clubs = ['운동', '운동', '취미교양', '봉사', '종교'].map(
      (category, i) => ({
        id: String(i),
        name: category + i,
        category,
        recruitmentStatus: 'OPEN',
      }),
    );
    mockList.mockReturnValue({ data: { clubs } });
    renderPage(result);
    const cards = screen.getAllByRole('link');
    expect(cards[0]).toHaveTextContent('봉사3');
    expect(cards[1]).toHaveTextContent('운동');
    expect(cards[2]).toHaveTextContent('취미교양2');
  });

  it('모집 중인 동아리를 먼저 보여 주고 중복 없이 더 보거나 전체를 펼친다', async () => {
    const user = userEvent.setup();
    const clubs = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      name: '동아리' + i,
      category: '공연',
      recruitmentStatus: i < 7 ? 'CLOSED' : 'OPEN',
    }));
    mockList.mockReturnValue({ data: { clubs } });
    renderPage(result);
    const names = () =>
      screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(names()).toHaveLength(3);
    const first = names();
    expect(first.map((href) => decodeURI(href!)).sort()).toEqual([
      '/clubDetail/@동아리7',
      '/clubDetail/@동아리8',
      '/clubDetail/@동아리9',
    ]);
    await user.click(option(/다른 동아리/));
    expect(names()).toHaveLength(6);
    expect(screen.getAllByRole('link')[3]).toHaveFocus();
    expect(names().slice(0, 3)).toEqual(first);
    await user.click(option(/추천 동아리 전체/));
    expect(new Set(names()).size).toBe(10);
    expect(screen.getAllByRole('link')[6]).toHaveFocus();
    expect(mockTrack.mock.calls).toEqual([
      [
        'Quiz Recommendations Expanded',
        {
          quiz: 'club_type',
          type: '공연',
          result_view: 'own',
          action: 'more',
          visible_count: 6,
          total_count: 10,
        },
      ],
      [
        'Quiz Recommendations Expanded',
        {
          quiz: 'club_type',
          type: '공연',
          result_view: 'own',
          action: 'all',
          visible_count: 10,
          total_count: 10,
        },
      ],
    ]);
    expect(screen.queryByRole('button', { name: /다른 동아리/ })).toBeNull();
  });

  it('새 동아리 프로필에는 개편된 첫 활동 보기에 맞는 근거를 보여 준다', () => {
    renderPage('/club-type?a=0002102121&v=3');
    expect(screen.getByText('나의 동아리 프로필')).toBeInTheDocument();
    expect(screen.getByText(/생각보다 즐거우면/)).toBeInTheDocument();
    expect(screen.queryByText(/손발이 맞는 순간/)).toBeNull();
  });

  it('v=2 링크는 성향 한 줄과 직접 선택한 근거 한 줄을 보여 준다', () => {
    renderPage(result + '&v=2');
    expect(screen.getByText(/첫 반응이 돌아오면/)).toBeInTheDocument();
    expect(screen.getByText(/종강하고도 내 한마디/)).toBeInTheDocument();
    expect(screen.queryByText(/처음 만난 팀에서도 이름을 짓고/)).toBeNull();
  });

  it('운동형의 기존 링크는 당시 선택한 보기의 설명을 유지한다', () => {
    const url = '/club-type?a=0002102121';
    const old = renderPage(url);
    expect(screen.getByText(/한 번 더 하자는 말/)).toBeInTheDocument();
    expect(screen.getByText(/다들 망설이면/)).toBeInTheDocument();
    old.unmount();
    renderPage(url + '&v=2');
    expect(screen.getByText(/손발이 맞는 순간/)).toBeInTheDocument();
    expect(screen.queryByText(/한 번 더 하자는 말/)).toBeNull();
  });

  it('채점에 기여한 답변을 근거로 보여 준다', () => {
    renderPage(result);
    expect(screen.getByText(/종강하고도 내 한마디/)).toBeInTheDocument();
    expect(
      screen.getByText(/처음 만난 팀에서도 이름을 짓고/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/선배들이 알려 주는 팁/)).toBeNull();
  });

  it('공유 주소에는 유형만 담고 친구는 자기 테스트를 새로 시작한다', async () => {
    const user = userEvent.setup();
    const page = renderPage(result + '&v=2');
    await user.click(option(/결과 공유하기/));
    const url = new URL(mockShare.mock.calls.at(-1)[0].url);
    expect(url.searchParams.get('friend')).toBe('공연');
    expect([...url.searchParams.keys()]).toEqual(['friend']);
    page.unmount();
    mockTrack.mockClear();
    renderPage(url.pathname + url.search);
    expect(screen.getByText('친구의 동아리 캐릭터는')).toBeInTheDocument();
    await user.click(option(/나도 테스트하기/));
    expect(await screen.findByText('Q1')).toBeInTheDocument();
    expect(mockTrack).toHaveBeenCalledWith(USER_EVENT.QUIZ_STARTED, {
      quiz: 'club_type',
      source: 'friend',
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('search')).toBeEmptyDOMElement();
  });

  it('알 수 없는 친구 유형은 시작 화면으로 보낸다', () => {
    renderPage('/club-type?friend=constructor');
    expect(option(/시작하기/)).toBeEnabled();
  });

  it('모집 상태 네 가지와 마감 안내를 보여 준다', async () => {
    const clubs = ['OPEN', 'CLOSED', 'ALWAYS', 'UPCOMING'].map(
      (recruitmentStatus, i) => ({
        id: String(i),
        name: String(i),
        recruitmentStatus,
      }),
    );
    mockList.mockReturnValue({ data: { clubs } });
    renderPage('/club-type?friend=공연');
    await userEvent.click(option(/다른 동아리/));
    expect(mockTrack).toHaveBeenCalledWith(
      'Quiz Recommendations Expanded',
      expect.objectContaining({
        result_view: 'friend',
        action: 'more',
        visible_count: 4,
      }),
    );
    for (const status of ['모집중', '모집마감', '모집예정', '상시모집'])
      expect(screen.getByText(status)).toBeInTheDocument();
    expect(screen.getByText(/알림 설정/)).toBeInTheDocument();
  });

  it('이미지 저장 클릭과 다운로드 요청을 순서대로 한 번씩 기록한다', async () => {
    const save = jest
      .spyOn(imageExport, 'saveClubTypeImage')
      .mockResolvedValueOnce(undefined);
    try {
      renderPage(result);
      await userEvent.click(option(/이미지 저장/));
      expect(mockTrack.mock.calls).toEqual([
        ['Quiz Image Save Button Clicked', { quiz: 'club_type', type: '공연' }],
        ['Quiz Image Download Requested', { quiz: 'club_type', type: '공연' }],
      ]);
    } finally {
      save.mockRestore();
    }
  });

  it('파일을 내려받을 수 없는 앱 웹뷰에서는 이미지 저장 버튼을 숨긴다', () => {
    const userAgent = jest
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Linux; Android 14; wv) MoadongApp/1.7.6');
    try {
      renderPage(result);
      expect(
        screen.queryByRole('button', { name: /이미지 저장/ }),
      ).not.toBeInTheDocument();
      expect(option(/결과 공유하기/)).toBeInTheDocument();
    } finally {
      userAgent.mockRestore();
    }
  });

  it('이미지 생성에 실패해도 다시 저장할 수 있다', async () => {
    const save = jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);
    try {
      renderPage(result);
      await userEvent.click(option(/이미지 저장/));
      expect(await screen.findByRole('alert')).toHaveTextContent(/저장/);
      expect(option(/이미지 저장/)).toBeEnabled();
      expect(mockTrack.mock.calls).toEqual([
        ['Quiz Image Save Button Clicked', { quiz: 'club_type', type: '공연' }],
        ['Quiz Image Generation Failed', { quiz: 'club_type', type: '공연' }],
      ]);
    } finally {
      save.mockRestore();
    }
  });
});
