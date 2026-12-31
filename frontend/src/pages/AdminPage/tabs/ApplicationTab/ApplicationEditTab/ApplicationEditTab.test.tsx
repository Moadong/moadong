import '@testing-library/jest-dom';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import {
  generateApplicationDraft,
  getAiDraftQuota,
  updateApplication,
} from '@/apis/application';
import { handleResponse } from '@/apis/utils/apiHelpers';
import { NAME_QUESTION_ID } from '@/constants/applicationForm';
import { ADMIN_EVENT } from '@/constants/eventName';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { NetworkError } from '@/errors';
import {
  useAiDraftQuota,
  useGetApplication,
} from '@/hooks/Queries/useApplication';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { theme } from '@/styles/theme';
import { ApplicationFormData, ApplicationFormMode } from '@/types/application';
import ApplicationEditTab from './ApplicationEditTab';

jest.mock('@/apis/application', () => ({
  createApplication: jest.fn(),
  generateApplicationDraft: jest.fn(),
  getAiDraftQuota: jest.fn(),
  updateApplication: jest.fn(),
}));
jest.mock('@/hooks/Queries/useApplication', () => ({
  useGetApplication: jest.fn(),
  useAiDraftQuota: jest.fn(),
}));
jest.mock('@/hooks/useDevice', () => ({
  __esModule: true,
  default: () => ({
    isMobile: false,
    isTablet: false,
    isLaptop: false,
    isDesktop: true,
  }),
}));
const mockTrackEvent = jest.fn();
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => ({
  __esModule: true,
  default: () => mockTrackEvent,
}));

const FORM_ID = 'form-id';

// 이름 질문을 두 번째로 옮겨 저장한 지원서
const savedForm = (title = '저장된 지원서'): ApplicationFormData => ({
  title,
  description: '설명',
  semesterYear: 2026,
  formMode: ApplicationFormMode.INTERNAL,
  questions: [
    {
      id: 2,
      title: '지원 동기',
      description: '',
      type: 'SHORT_TEXT',
      options: { required: true },
      items: [],
    },
    {
      id: NAME_QUESTION_ID,
      title: '이름을 입력해주세요',
      description: '',
      type: 'SHORT_TEXT',
      options: { required: true },
      items: [],
    },
  ],
});

const mockApplication = (
  state: Partial<ReturnType<typeof useGetApplication>>,
) => {
  jest.mocked(useGetApplication).mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    ...state,
  } as unknown as ReturnType<typeof useGetApplication>);
};

const renderEditTab = (path = `/edit/${FORM_ID}`) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // rerender에 같은 엘리먼트를 넘기면 React가 다시 그리지 않으므로 매번 새로 만든다
  const ui = () => (
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path='/new' element={<ApplicationEditTab />} />
            <Route
              path='/edit/:applicationFormId'
              element={<ApplicationEditTab />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>
  );
  const result = render(ui());
  return {
    ...result,
    queryClient,
    rerenderEditTab: () => result.rerender(ui()),
  };
};

const isBefore = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('ApplicationEditTab', () => {
  beforeEach(() => {
    localStorage.clear();
    mockTrackEvent.mockClear();
    jest.mocked(generateApplicationDraft).mockClear();
    useAdminClubStore.setState({ clubId: 'club-id' });
    jest.mocked(useAiDraftQuota).mockReturnValue({
      data: undefined,
    } as unknown as ReturnType<typeof useAiDraftQuota>);
  });

  it('캐시에 지원서가 이미 있으면 첫 렌더부터 저장된 질문 순서로 그린다', () => {
    mockApplication({ data: savedForm() });

    renderEditTab();

    expect(
      isBefore(
        screen.getByDisplayValue('지원 동기'),
        screen.getByDisplayValue('이름을 입력해주세요'),
      ),
    ).toBe(true);
  });

  it('지원서가 늦게 오면 기본 템플릿을 그리지 않고 도착한 순서로 그린다', () => {
    mockApplication({ isLoading: true });
    const { rerenderEditTab } = renderEditTab();

    // 로딩 중에는 템플릿의 이름 질문이 그려지지 않는다
    expect(
      screen.queryByDisplayValue('이름을 입력해주세요'),
    ).not.toBeInTheDocument();

    mockApplication({ data: savedForm() });
    rerenderEditTab();

    expect(
      isBefore(
        screen.getByDisplayValue('지원 동기'),
        screen.getByDisplayValue('이름을 입력해주세요'),
      ),
    ).toBe(true);
  });

  it('외부 지원서로 저장된 지원서는 첫 렌더부터 외부 링크를 보여 준다', () => {
    mockApplication({
      data: {
        ...savedForm(),
        formMode: ApplicationFormMode.EXTERNAL,
        externalApplicationUrl: 'https://forms.gle/example',
      },
    });

    renderEditTab();

    expect(
      screen.getByDisplayValue('https://forms.gle/example'),
    ).toBeInTheDocument();
  });

  it('같은 지원서를 다시 불러와도 편집 중인 제목을 덮어쓰지 않는다', async () => {
    mockApplication({ data: savedForm() });
    const { rerenderEditTab } = renderEditTab();

    const title = screen.getByPlaceholderText('지원서 제목을 입력하세요');
    await userEvent.clear(title);
    await userEvent.type(title, '편집 중인 제목');

    // 다시 불러오기로 서버 데이터가 새 객체로 온 경우
    mockApplication({ data: savedForm('서버에서 바뀐 제목') });
    rerenderEditTab();

    expect(title).toHaveValue('편집 중인 제목');
  });
  it('받아 둔 지원서가 있으면 다시 불러오기가 실패해도 편집 중인 내용을 유지한다', async () => {
    mockApplication({ data: savedForm() });
    const { rerenderEditTab } = renderEditTab();

    const title = screen.getByPlaceholderText('지원서 제목을 입력하세요');
    await userEvent.clear(title);
    await userEvent.type(title, '편집 중인 제목');

    // 백그라운드 재조회 실패: 이전 데이터는 남아 있고 isError만 true가 된다
    mockApplication({
      data: savedForm(),
      isError: true,
      error: new Error('네트워크 오류'),
    });
    rerenderEditTab();

    expect(title).toBeInTheDocument();
    expect(title).toHaveValue('편집 중인 제목');
  });

  it('받아 둔 지원서 없이 불러오기가 실패하면 실패 안내를 보여 준다', () => {
    mockApplication({ isError: true, error: new Error('네트워크 오류') });

    renderEditTab();

    expect(
      screen.getByText(/지원서 정보를 불러오는데 실패했습니다/),
    ).toBeInTheDocument();
  });
  it('저장이 실패하면 실패 원인과 함께 이벤트를 남긴다', async () => {
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    jest.mocked(updateApplication).mockRejectedValue(new NetworkError());
    mockApplication({ data: savedForm() });
    renderEditTab();

    await userEvent.click(screen.getByRole('button', { name: '저장하기' }));

    await waitFor(() =>
      expect(mockTrackEvent).toHaveBeenCalledWith(
        ADMIN_EVENT.APPLICATION_FORM_SAVE_FAILED,
        expect.objectContaining({
          is_edit: true,
          form_mode: ApplicationFormMode.INTERNAL,
          error_type: 'network',
        }),
      ),
    );
  });

  describe('AI 초안 코치마크', () => {
    const renderNewForm = () => {
      mockApplication({ data: undefined });
      return renderEditTab('/new');
    };
    const mockRemaining = (remaining: number) =>
      jest.mocked(useAiDraftQuota).mockReturnValue({
        data: { remaining },
      } as unknown as ReturnType<typeof useAiDraftQuota>);

    beforeEach(() => mockRemaining(3));

    it('아직 보지 않았으면 코치마크를 보여 주고 노출 이벤트를 남긴다', () => {
      renderNewForm();

      expect(
        screen.getByRole('status', { name: 'AI 초안 생성 안내' }),
      ).toBeInTheDocument();
      expect(mockTrackEvent).toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_VIEWED,
      );
    });

    it('확인을 누르면 닫고 본 기록과 이벤트를 남긴다', async () => {
      renderNewForm();

      await userEvent.click(screen.getByRole('button', { name: '확인' }));

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(localStorage.getItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN)).toBe(
        'true',
      );
      expect(mockTrackEvent).toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_DISMISSED,
      );
    });

    it('이미 본 기록이 있으면 보여 주지 않는다', () => {
      localStorage.setItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN, 'true');
      renderNewForm();

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(mockTrackEvent).not.toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_VIEWED,
      );
    });

    it('AI 버튼을 누르면 코치마크를 닫고 본 기록을 남긴다', async () => {
      renderNewForm();

      await userEvent.click(
        screen.getByRole('button', { name: /AI로 초안 생성/ }),
      );

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(localStorage.getItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN)).toBe(
        'true',
      );
      expect(mockTrackEvent).not.toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_DISMISSED,
      );
      expect(generateApplicationDraft).toHaveBeenCalled();
    });

    it('AI 버튼의 설명으로 코치마크 본문을 읽어 준다', () => {
      renderNewForm();

      expect(
        screen.getByRole('button', { name: /AI로 초안 생성/ }),
      ).toHaveAccessibleDescription(
        '등록한 동아리 정보로 지원서 질문을 채워 줘요. 매달 3회까지 쓸 수 있어요.',
      );
    });

    it('본 기록 저장이 실패해도 코치마크를 닫고 AI 생성을 이어 간다', async () => {
      const setItem = jest
        .spyOn(Storage.prototype, 'setItem')
        .mockImplementation(() => {
          throw new DOMException('full', 'QuotaExceededError');
        });
      // 실패해도 다음 테스트의 저장소가 막히지 않게 반드시 되돌린다
      try {
        renderNewForm();

        await userEvent.click(
          screen.getByRole('button', { name: /AI로 초안 생성/ }),
        );

        expect(
          screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
        ).not.toBeInTheDocument();
        expect(generateApplicationDraft).toHaveBeenCalled();
      } finally {
        setItem.mockRestore();
      }
    });

    it('남은 횟수를 받기 전에 AI 버튼을 눌렀으면 생성 응답으로 남은 횟수가 와도 띄우지 않는다', async () => {
      jest.mocked(useAiDraftQuota).mockReturnValue({
        data: undefined,
      } as unknown as ReturnType<typeof useAiDraftQuota>);
      jest.mocked(generateApplicationDraft).mockResolvedValue({
        title: 'AI 지원서',
        description: '',
        questions: [],
        aiGenerated: true,
        remaining: 2,
      });
      renderNewForm();

      await userEvent.click(
        screen.getByRole('button', { name: /AI로 초안 생성/ }),
      );

      await waitFor(() =>
        expect(screen.getByText('이번 달 2회 남음')).toBeInTheDocument(),
      );
      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(mockTrackEvent).not.toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_VIEWED,
      );
    });

    it('기존 지원서를 고칠 때는 보여 주지 않는다', () => {
      mockApplication({ data: savedForm() });
      renderEditTab();
      expect(
        screen.queryByRole('button', { name: /AI로 초안 생성/ }),
      ).not.toBeInTheDocument();

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
    });

    it('외부지원서로 바꾸면 숨긴다', async () => {
      renderNewForm();

      await userEvent.click(screen.getByRole('button', { name: '외부지원서' }));
      expect(
        screen.queryByRole('button', { name: /AI로 초안 생성/ }),
      ).not.toBeInTheDocument();

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
    });

    it('생성 중에는 중복 요청을 막고 마지막 횟수 사용 후 다음 달을 안내한다', async () => {
      mockRemaining(1);
      type Draft = Awaited<ReturnType<typeof generateApplicationDraft>>;
      let finish!: (result: Draft) => void;
      const pending = new Promise<Draft>((resolve) => {
        finish = resolve;
      });
      jest.mocked(generateApplicationDraft).mockReturnValueOnce(pending);
      renderNewForm();
      const button = screen.getByRole('button', { name: 'AI로 초안 생성' });
      expect(button).toHaveAttribute('type', 'button');
      await userEvent.click(button);
      await screen.findByText('초안 생성 중…');
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-busy', 'true');
      await userEvent.click(button);
      expect(generateApplicationDraft).toHaveBeenCalledTimes(1);
      finish({
        title: '초안',
        description: '',
        questions: [],
        aiGenerated: true,
        remaining: 0,
      });
      await screen.findByText('이번 달 0회 남음');
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(
        '다음 달에 다시 이용할 수 있어요.',
      );
    });

    it('한도를 다 썼으면 보여 주지 않고 본 기록도 남기지 않는다', () => {
      mockRemaining(0);
      renderNewForm();
      expect(
        screen.getByRole('button', { name: /이번 달 0회 남음/ }),
      ).toBeDisabled();

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(
        localStorage.getItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN),
      ).toBeNull();
    });

    it('남은 횟수를 받기 전에는 보여 주지 않고 노출 이벤트도 남기지 않는다', () => {
      jest.mocked(useAiDraftQuota).mockReturnValue({
        data: undefined,
      } as unknown as ReturnType<typeof useAiDraftQuota>);
      renderNewForm();

      expect(
        screen.queryByRole('status', { name: 'AI 초안 생성 안내' }),
      ).not.toBeInTheDocument();
      expect(mockTrackEvent).not.toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_COACHMARK_VIEWED,
      );
    });
  });

  describe('AI 초안 생성 실패', () => {
    const DRAFT_FAILED = '지원서 초안 생성에 실패했습니다.';
    const UNAVAILABLE =
      '지금은 AI 초안을 생성할 수 없습니다. 잠시 후 다시 시도해주세요.';

    // generateApplicationDraft와 같은 기본 문구로 handleResponse를 거쳐 실제와 같은 에러를 만든다
    const errorFromServer = (status: number, body: unknown) =>
      handleResponse(
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
        DRAFT_FAILED,
      ).catch((error: unknown) => error);

    const clickDraftButton = () =>
      userEvent.click(screen.getByRole('button', { name: /AI로 초안 생성/ }));

    let alertSpy: jest.SpyInstance;
    let confirmSpy: jest.SpyInstance;

    beforeEach(() => {
      alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
      confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
      localStorage.setItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN, 'true');
      jest.mocked(useAiDraftQuota).mockReturnValue({
        data: { remaining: 3 },
      } as unknown as ReturnType<typeof useAiDraftQuota>);
      mockApplication({ data: undefined });
    });

    afterEach(() => {
      alertSpy.mockRestore();
      confirmSpy.mockRestore();
    });

    const useRealQuotaQuery = () => {
      const actual = jest.requireActual<
        typeof import('@/hooks/Queries/useApplication')
      >('@/hooks/Queries/useApplication');
      jest.mocked(useAiDraftQuota).mockImplementation(actual.useAiDraftQuota);
    };

    it('소진 후 재조회가 실패해도 이전 조회값으로 버튼을 다시 켜지 않는다', async () => {
      useRealQuotaQuery();
      jest
        .mocked(getAiDraftQuota)
        .mockResolvedValueOnce({ limit: 3, used: 2, remaining: 1 })
        .mockRejectedValueOnce(new Error('조회 실패'));
      jest.mocked(generateApplicationDraft).mockResolvedValueOnce({
        title: '초안',
        description: '',
        questions: [],
        aiGenerated: true,
        remaining: 0,
      });
      const { queryClient } = renderEditTab('/new');
      await screen.findByText('이번 달 1회 남음');
      await clickDraftButton();
      await waitFor(() =>
        expect(
          queryClient.getQueryCache().findAll({
            type: 'active',
            predicate: (query) => query.state.status === 'error',
          }),
        ).toHaveLength(1),
      );
      expect(screen.getByText('이번 달 0회 남음')).toBeDisabled();
    });

    it('월말 요청을 서버가 새 달에 차감하면 먼저 조회한 3회를 2회로 정정한다', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-31T23:59:55+09:00') });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      useRealQuotaQuery();
      jest
        .mocked(getAiDraftQuota)
        .mockResolvedValueOnce({ limit: 3, used: 2, remaining: 1 })
        .mockResolvedValueOnce({ limit: 3, used: 0, remaining: 3 })
        .mockResolvedValueOnce({ limit: 3, used: 1, remaining: 2 });
      let finish!: () => void;
      jest.mocked(generateApplicationDraft).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () =>
              resolve({
                title: '초안',
                description: '',
                questions: [],
                aiGenerated: true,
                remaining: 2,
              });
          }),
      );
      try {
        renderEditTab('/new');
        await screen.findByText('이번 달 1회 남음');
        await user.click(
          screen.getByRole('button', { name: 'AI로 초안 생성' }),
        );
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5100);
        });
        await screen.findByText('이번 달 3회 남음');
        finish();
        await screen.findByText('이번 달 2회 남음');
      } finally {
        jest.useRealTimers();
      }
    });

    it('브라우저가 먼저 새 달로 넘어가 429를 받아도 서버 재조회가 3회면 다시 활성화한다', async () => {
      useRealQuotaQuery();
      let finish!: () => void;
      jest
        .mocked(getAiDraftQuota)
        .mockResolvedValueOnce({ limit: 3, used: 0, remaining: 3 })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finish = () => resolve({ limit: 3, used: 0, remaining: 3 });
            }),
        );
      jest
        .mocked(generateApplicationDraft)
        .mockRejectedValueOnce(await errorFromServer(429, {}));
      renderEditTab('/new');
      await screen.findByText('이번 달 3회 남음');
      await clickDraftButton();
      expect(await screen.findByText('이번 달 0회 남음')).toBeDisabled();
      finish();
      await screen.findByText('이번 달 3회 남음');
      expect(
        screen.getByRole('button', { name: 'AI로 초안 생성' }),
      ).toBeEnabled();
    });

    it('429 이후 같은 달의 오래된 응답을 무시하고 한국 시간 새해 첫날에 다시 조회한다', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-31T23:59:55+09:00') });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      useRealQuotaQuery();
      const quota = jest.mocked(getAiDraftQuota);
      quota.mockClear();
      let resolveOldQuota!: () => void;
      const oldQuota = new Promise<Awaited<ReturnType<typeof getAiDraftQuota>>>(
        (resolve) => {
          resolveOldQuota = () => resolve({ limit: 3, used: 2, remaining: 1 });
        },
      );
      quota
        .mockReturnValueOnce(oldQuota)
        .mockResolvedValueOnce({ limit: 3, used: 3, remaining: 0 })
        .mockResolvedValueOnce({ limit: 3, used: 0, remaining: 3 });
      try {
        jest
          .mocked(generateApplicationDraft)
          .mockRejectedValueOnce(await errorFromServer(429, {}));
        renderEditTab('/new');
        await user.click(
          screen.getByRole('button', { name: 'AI로 초안 생성' }),
        );
        expect(await screen.findByText('이번 달 0회 남음')).toBeDisabled();
        await act(async () => {
          resolveOldQuota();
          await jest.advanceTimersByTimeAsync(100);
        });
        expect(screen.getByText('이번 달 0회 남음')).toBeDisabled();
        expect(quota).toHaveBeenCalledTimes(2);
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5000);
        });
        expect(quota).toHaveBeenCalledTimes(3);
        await screen.findByText('이번 달 3회 남음');
        expect(
          screen.getByRole('button', { name: 'AI로 초안 생성' }),
        ).toBeEnabled();
      } finally {
        jest.useRealTimers();
      }
    });

    it('429 응답은 소진 상태로 바꾸고 잔여 횟수를 한 번만 표시한다', async () => {
      jest
        .mocked(generateApplicationDraft)
        .mockRejectedValueOnce(await errorFromServer(429, {}));
      renderEditTab('/new');
      await clickDraftButton();
      expect(await screen.findByText('이번 달 0회 남음')).toBeDisabled();
      expect(
        screen.getByText('다음 달에 다시 이용할 수 있어요.'),
      ).toBeVisible();
    });

    it('카운터 장애(503)면 서버 문구를 한 번만 띄우고 작성 중인 폼과 남은 횟수를 그대로 둔다', async () => {
      jest.mocked(generateApplicationDraft).mockRejectedValue(
        await errorFromServer(503, {
          statuscode: '600-18',
          message: UNAVAILABLE,
          data: null,
        }),
      );
      renderEditTab('/new');
      await userEvent.type(
        screen.getByPlaceholderText('지원서 제목을 입력하세요'),
        '작성 중인 제목',
      );

      await clickDraftButton();

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith(UNAVAILABLE));
      expect(
        screen.getByPlaceholderText('지원서 제목을 입력하세요'),
      ).toHaveValue('작성 중인 제목');
      expect(screen.getByText('이번 달 3회 남음')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'AI로 초안 생성' }),
      ).toBeEnabled();
      expect(mockTrackEvent).toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_GENERATION_FAILED,
        expect.objectContaining({ status: 503, error_code: '600-18' }),
      );
    });

    it('서버가 문구를 주지 않으면 기본 문구를 한 번만 띄운다', async () => {
      jest
        .mocked(generateApplicationDraft)
        .mockRejectedValue(await errorFromServer(500, {}));
      renderEditTab('/new');

      await clickDraftButton();

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith(DRAFT_FAILED));
    });

    it('시간이 초과되면 타임아웃 안내를 그대로 띄운다', async () => {
      const timeout = new NetworkError(
        '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.',
      );
      jest.mocked(generateApplicationDraft).mockRejectedValue(timeout);
      renderEditTab('/new');

      await clickDraftButton();

      await waitFor(() =>
        expect(alertSpy).toHaveBeenCalledWith(timeout.message),
      );
      expect(mockTrackEvent).toHaveBeenCalledWith(
        ADMIN_EVENT.AI_DRAFT_GENERATION_FAILED,
        expect.objectContaining({
          status: undefined,
          error_code: undefined,
          message: timeout.message,
        }),
      );
    });
  });
});
