import { signInAdmin } from '@/mocks/adminSession';
import '@testing-library/jest-dom';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { format } from 'date-fns';
import fetchMock from 'jest-fetch-mock';
import { ThemeProvider } from 'styled-components';
import { queryKeys } from '@/constants/queryKeys';
import { useGetClubDetail } from '@/hooks/Queries/useClub';
import {
  extendedRecruitmentEnd,
  mockRecruitmentServer,
  recruitmentClubMock,
  recruitmentDetailUrl,
  recruitmentJsonResponse,
  recruitmentPatchWrite,
  toRecruitmentDetailMock,
} from '@/mocks/recruitment';
import { theme } from '@/styles/theme';
import type { ClubDetail } from '@/types/club';
import RecruitEditTab from './RecruitEditTab';

beforeEach(signInAdmin);

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);
jest.mock('react-datepicker/dist/react-datepicker.css', () => ({}));
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/feedbackPrompt/feedbackPromptController', () => ({
  requestFeedbackPrompt: jest.fn(),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());

function EditorOutlet() {
  const { data } = useGetClubDetail(recruitmentClubMock.id, { enabled: false });
  return <Outlet context={data} />;
}

function openEditor(
  view: 'PC' | '모바일' = 'PC',
  initial: Partial<ClubDetail> = {},
) {
  jest.replaceProperty(window, 'innerWidth', view === '모바일' ? 375 : 1280);
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const club = {
    ...toRecruitmentDetailMock(recruitmentClubMock),
    ...initial,
  } as ClubDetail;
  client.setQueryData(queryKeys.club.detail(club.id), club);
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <Routes>
            <Route element={<EditorOutlet />}>
              <Route index element={<RecruitEditTab />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  const save = async () => {
    const name = '저장하기';
    fireEvent.click(screen.getByRole('button', { name }));
    await waitFor(() => expect(client.isMutating()).toBe(0));
  };
  return Object.assign(save, { client });
}

function target(value: string) {
  fireEvent.change(screen.getByPlaceholderText('모집대상을 입력해주세요'), {
    target: { value },
  });
}

function changeEnd() {
  fireEvent.change(screen.getByLabelText('모집 종료 일시'), {
    target: {
      value: format(new Date(extendedRecruitmentEnd), "yyyy-MM-dd'T'HH:mm"),
    },
  });
}

beforeEach(() => {
  fetchMock.resetMocks();
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const modalRoot = document.createElement('div');
  modalRoot.id = 'modal-root';
  document.body.replaceChildren(modalRoot);
});
afterEach(() => jest.restoreAllMocks());

describe('#2694 모집정보 저장 범위', () => {
  it.each(['PC', '모바일'] as const)(
    '%s에서 대상만 바꾸면 기간과 URL은 보내지 않는다',
    async (view) => {
      const save = openEditor(view);
      const api = mockRecruitmentServer();
      target('재학생');
      await save();
      expect(api.writes).toEqual([
        recruitmentPatchWrite({ recruitmentTarget: '재학생' }),
      ]);
    },
  );

  it('모바일에서 종료일만 바꿔도 기간 한 쌍만 전송한다', async () => {
    const save = openEditor('모바일');
    const api = mockRecruitmentServer();
    changeEnd();
    await save();
    expect(api.writes).toEqual([
      recruitmentPatchWrite({
        recruitmentStart: recruitmentClubMock.recruitmentStart,
        recruitmentEnd: extendedRecruitmentEnd,
      }),
    ]);
  });

  it('모집 대상을 지우면 명시적인 null만 전송한다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer();
    target('');
    await save();
    expect(api.writes).toEqual([
      recruitmentPatchWrite({ recruitmentTarget: null }),
    ]);
  });

  it('PC에서 수정한 대상을 원복하면 저장하지 않는다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer();
    target('재학생');
    target(recruitmentClubMock.recruitmentTarget);
    await save();
    expect(api.writes).toEqual([]);
  });

  it('모집 대상 저장 후에도 기존 외부 지원 URL을 보존한다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer();
    target('재학생');
    await save();
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      version: 13,
      recruitmentTarget: '재학생',
    });
  });
});

describe('#2694 동시 편집', () => {
  it('모바일에서 기간을 바꿔도 먼저 저장된 모집 대상을 덮어쓰지 않는다', async () => {
    const save = openEditor('모바일');
    const api = mockRecruitmentServer({ recruitmentTarget: '신입생' });
    changeEnd();
    await save();
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      version: 13,
      recruitmentTarget: '신입생',
    });
    expect(api.writes.map((w) => w.status)).toEqual([409]);
  });

  it('PC에서 대상을 저장해도 다른 관리자가 바꾼 마감일을 되돌리지 않는다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer({
      recruitmentEnd: extendedRecruitmentEnd,
    });
    target('재학생');
    await save();
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      version: 13,
      recruitmentEnd: extendedRecruitmentEnd,
    });
    expect(api.writes.map((w) => w.status)).toEqual([409]);
  });

  it('같은 모집 대상이 충돌하면 선택 전까지 최신 값과 내 입력을 모두 유지한다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer({ recruitmentTarget: '신입생' });
    target('재학생');
    await save();
    expect(api.read().recruitmentTarget).toBe('신입생');
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    expect(screen.getByPlaceholderText('모집대상을 입력해주세요')).toHaveValue(
      '재학생',
    );
    expect(screen.getByText('신입생')).toBeInTheDocument();
  });

  it('충돌 후 최신 정보를 조회하고 사용자가 다시 저장하면 대상만 보낸다', async () => {
    const save = openEditor();
    const other = {
      recruitmentEnd: extendedRecruitmentEnd,
      externalApplicationUrl: 'https://example.invalid/new',
    };
    const api = mockRecruitmentServer(other);
    target('재학생');
    await save();
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    expect(
      fetchMock.mock.calls.some(([url]) => url === recruitmentDetailUrl),
    ).toBe(true);
    await save();
    expect(api.writes).toEqual([
      {
        ...recruitmentPatchWrite({ recruitmentTarget: '재학생' }),
        status: 409,
      },
      recruitmentPatchWrite({ recruitmentTarget: '재학생' }, 13),
    ]);
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      ...other,
      recruitmentTarget: '재학생',
      version: 14,
    });
  });
});

describe('#2694 충돌 선택과 재시도', () => {
  it.each(['최신 내용 사용', '내 초안 유지'])(
    '%s 선택 뒤 남은 변경만 저장한다',
    async (choice) => {
      const save = openEditor('모바일');
      const api = mockRecruitmentServer({ recruitmentTarget: '신입생' });
      target('재학생');
      changeEnd();
      await save();
      expect(api.writes.map((w) => w.status)).toEqual([409]);
      fireEvent.click(screen.getByRole('button', { name: choice }));
      expect(api.writes).toHaveLength(1);
      await save();
      expect(api.writes[1]).toEqual(
        recruitmentPatchWrite(
          {
            recruitmentStart: recruitmentClubMock.recruitmentStart,
            recruitmentEnd: extendedRecruitmentEnd,
            ...(choice === '내 초안 유지'
              ? { recruitmentTarget: '재학생' }
              : {}),
          },
          13,
        ),
      );
    },
  );

  it('같은 결과를 먼저 저장했다면 재전송하지 않는다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer({ recruitmentTarget: '재학생' });
    target('재학생');
    await save();
    await save();
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([undefined, -1, 1.5])(
    '유효하지 않은 조회 버전 %s로 저장하지 않는다',
    async (version) => {
      const save = openEditor('PC', { version });
      const api = mockRecruitmentServer();
      target('재학생');
      await save();
      expect(api.writes).toEqual([]);
    },
  );

  it('모집 종료일만 삭제하면 전송하지 않는다', async () => {
    const save = openEditor('모바일');
    const api = mockRecruitmentServer();
    fireEvent.change(screen.getByLabelText('모집 종료 일시'), {
      target: { value: '' },
    });
    await save();
    expect(api.writes).toEqual([]);
  });
});

describe('#2694 재조회와 저장 도중의 변경', () => {
  const input = () => screen.getByPlaceholderText('모집대상을 입력해주세요');
  const clickSave = () =>
    fireEvent.click(screen.getByRole('button', { name: '저장하기' }));

  it('편집 중 캐시가 갱신돼도 기존 조회 버전으로 충돌을 감지한다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer({
      recruitmentEnd: extendedRecruitmentEnd,
    });
    target('신입생');
    save.client.setQueryData(
      queryKeys.club.detail(recruitmentClubMock.id),
      toRecruitmentDetailMock(api.read()),
    );
    await waitFor(() =>
      expect(
        save.client.getQueryData(queryKeys.club.detail(recruitmentClubMock.id)),
      ).toMatchObject({ version: 13 }),
    );
    expect(input()).toHaveValue('신입생');
    await save();
    expect(api.writes).toEqual([
      {
        ...recruitmentPatchWrite({ recruitmentTarget: '신입생' }),
        status: 409,
      },
    ]);
    await save();
    expect(api.read().recruitmentEnd).toBe(extendedRecruitmentEnd);
  });

  it('저장 도중 추가 입력과 중복 클릭을 구분한다', async () => {
    const save = openEditor();
    const api = mockRecruitmentServer();
    target('신입생');
    clickSave();
    target('재학생');
    clickSave();
    await waitFor(() => expect(save.client.isMutating()).toBe(0));
    expect(api.writes).toEqual([
      recruitmentPatchWrite({ recruitmentTarget: '신입생' }),
    ]);
    expect(input()).toHaveValue('재학생');
    await save();
    expect(api.writes[1]).toEqual(
      recruitmentPatchWrite({ recruitmentTarget: '재학생' }, 13),
    );
  });

  it('재조회 실패 시 버전과 초안을 보존하고 재시도에도 추가로 편집한 기간을 섞지 않는다', async () => {
    const save = openEditor('모바일');
    const api = mockRecruitmentServer({
      externalApplicationUrl: 'https://example.invalid/new',
    });
    fetchMock
      .mockResponseOnce(async () =>
        recruitmentJsonResponse({ statuscode: '100-1' }, 409),
      )
      .mockResponseOnce(async () => recruitmentJsonResponse({}, 500));
    target('재학생');
    clickSave();
    changeEnd();
    await waitFor(() => expect(save.client.isMutating()).toBe(0));
    expect(input()).toHaveValue('재학생');
    const retry = () =>
      fireEvent.click(screen.getByRole('button', { name: '모집 대상만 저장' }));
    retry();
    await waitFor(() => expect(save.client.isMutating()).toBe(0));
    expect(api.writes).toEqual([
      {
        ...recruitmentPatchWrite({ recruitmentTarget: '재학생' }),
        status: 409,
      },
    ]);
    retry();
    await waitFor(() => expect(save.client.isMutating()).toBe(0));
    expect(api.writes[1]).toEqual(
      recruitmentPatchWrite({ recruitmentTarget: '재학생' }, 13),
    );
    expect(api.read().externalApplicationUrl).toBe(
      'https://example.invalid/new',
    );
    await save();
    expect(api.writes[2]).toEqual(
      recruitmentPatchWrite(
        {
          recruitmentStart: recruitmentClubMock.recruitmentStart,
          recruitmentEnd: extendedRecruitmentEnd,
        },
        14,
      ),
    );
  });

  it.each([400, 500])(
    '저장 실패 %i 이후에도 입력과 버전을 유지한다',
    async (status) => {
      const save = openEditor();
      const api = mockRecruitmentServer();
      fetchMock.mockResponseOnce(async () =>
        recruitmentJsonResponse({}, status),
      );
      target('신입생');
      await save();
      expect(input()).toHaveValue('신입생');
      await save();
      expect(api.writes).toEqual([
        recruitmentPatchWrite({ recruitmentTarget: '신입생' }),
      ]);
    },
  );

  it('장문과 줄바꿈이 있는 새 모집 대상을 보존하고 기간만 재저장한다', async () => {
    const save = openEditor('모바일');
    const recruitmentTarget = '  학부생\r\n' + '대'.repeat(20) + '🙂  ';
    const api = mockRecruitmentServer({ recruitmentTarget });
    changeEnd();
    await save();
    await save();
    expect(api.writes[1]).toEqual(
      recruitmentPatchWrite(
        {
          recruitmentStart: recruitmentClubMock.recruitmentStart,
          recruitmentEnd: extendedRecruitmentEnd,
        },
        13,
      ),
    );
    expect(api.read().recruitmentTarget).toBe(recruitmentTarget);
  });

  it('기존 상시모집 종료일을 임의로 다시 계산하지 않는다', async () => {
    const save = openEditor('PC', {
      recruitmentEnd: '2999.12.31 23:59',
      recruitmentStatus: 'ALWAYS',
    });
    const api = mockRecruitmentServer();
    target('재학생');
    await save();
    expect(api.writes[0]).toEqual(
      recruitmentPatchWrite({ recruitmentTarget: '재학생' }),
    );
  });

  it('모집 기간을 모두 지우면 두 날짜를 null로 전송한다', async () => {
    const save = openEditor('모바일');
    const api = mockRecruitmentServer();
    for (const label of ['모집 시작 일시', '모집 종료 일시']) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: '' } });
    }
    await save();
    expect(api.writes).toEqual([
      recruitmentPatchWrite({ recruitmentStart: null, recruitmentEnd: null }),
    ]);
    expect(
      save.client.getQueryData(queryKeys.club.detail(recruitmentClubMock.id)),
    ).toMatchObject({ recruitmentStart: '미정', recruitmentEnd: '미정' });
  });
});

describe('#2694 반복 충돌과 복구', () => {
  it('재저장 직전 같은 대상이 다시 바뀌면 새 선택을 받고 최신 URL과 기간을 보존한다', async () => {
    const save = openEditor();
    const other = {
      recruitmentEnd: extendedRecruitmentEnd,
      externalApplicationUrl: 'https://example.invalid/first',
    };
    const first = mockRecruitmentServer(other);
    target('재학생');
    await save();
    expect(first.writes.map((w) => w.status)).toEqual([409]);
    const latest = {
      ...other,
      externalApplicationUrl: 'https://example.invalid/second',
      version: 14,
      recruitmentTarget: '신입생',
    };
    const second = mockRecruitmentServer(latest);
    await save();
    expect(second.read()).toEqual({ ...recruitmentClubMock, ...latest });
    expect(second.writes).toEqual([
      {
        ...recruitmentPatchWrite({ recruitmentTarget: '재학생' }, 13),
        status: 409,
      },
    ]);
    fireEvent.click(screen.getByRole('button', { name: '내 초안 유지' }));
    await save();
    expect(second.writes[1]).toEqual(
      recruitmentPatchWrite({ recruitmentTarget: '재학생' }, 14),
    );
    expect(second.read()).toEqual({
      ...recruitmentClubMock,
      ...latest,
      version: 15,
      recruitmentTarget: '재학생',
    });
    expect(
      save.client.getQueryData(queryKeys.club.detail(recruitmentClubMock.id)),
    ).toMatchObject(toRecruitmentDetailMock(second.read()));
  });

  it.each([
    ['이전 버전', { version: recruitmentClubMock.version }],
    ['날짜 형식 오류', { version: 13, recruitmentStart: 'invalid' }],
    ['다른 동아리', { version: 13, id: 'other' }],
  ] as const)(
    '409 재조회 결과가 유효하지 않으면 기준값과 초안을 유지한다 (%s)',
    async (_, invalid) => {
      const save = openEditor();
      const api = mockRecruitmentServer({
        recruitmentEnd: extendedRecruitmentEnd,
      });
      fetchMock
        .mockResponseOnce(async () =>
          recruitmentJsonResponse({ statuscode: '100-1' }, 409),
        )
        .mockResponseOnce(async () =>
          recruitmentJsonResponse({
            data: {
              club: {
                ...toRecruitmentDetailMock(recruitmentClubMock),
                ...invalid,
                recruitmentTarget: '잘못된 응답',
              },
            },
          }),
        );
      target('재학생');
      await save();
      expect(
        save.client.getQueryData(queryKeys.club.detail(recruitmentClubMock.id)),
      ).toMatchObject(toRecruitmentDetailMock(recruitmentClubMock));
      expect(
        screen.getByPlaceholderText('모집대상을 입력해주세요'),
      ).toHaveValue('재학생');
      await save();
      expect(api.writes).toEqual([
        {
          ...recruitmentPatchWrite({ recruitmentTarget: '재학생' }),
          status: 409,
        },
      ]);
    },
  );
});
