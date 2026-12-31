import { STORAGE_KEYS } from '@/constants/storageKeys';
import { adminClubId, signInAdmin } from '@/mocks/adminSession';
import '@testing-library/jest-dom';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fetchMock from 'jest-fetch-mock';
import { ThemeProvider } from 'styled-components';
import { theme } from '@/styles/theme';
import ClubInfoEditTab from './ClubInfoEditTab';

beforeEach(signInAdmin);

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/feedbackPrompt/feedbackPromptController', () => ({
  requestFeedbackPrompt: jest.fn(),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());

const originalWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = originalWidth;
  jest.restoreAllMocks();
  fetchMock.resetMocks();
});

function openEditor(width: number, division?: string | null) {
  window.innerWidth = width;
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(<div id='modal-root' />);
  let club = {
    id: adminClubId,
    version: 3,
    logo: 'logo.png',
    cover: 'cover.png',
    division,
    name: '사진',
    category: '학술',
  };
  const writes: unknown[] = [];
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  fetchMock.mockResponse(async (request) => {
    const patch = await request.json();
    writes.push(patch);
    return {
      body: JSON.stringify({
        data: {
          club: { ...club, ...patch.changes, version: patch.version + 1 },
        },
      }),
      headers: { 'Content-Type': 'application/json' },
    };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={club} />}>
              <Route index element={<ClubInfoEditTab />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  async function save(changes: Record<string, string>) {
    await user.click(screen.getByRole('button', { name: '저장하기' }));
    await waitFor(() =>
      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining('성공'),
      ),
    );
    expect(writes).toEqual([
      { expectedClubId: adminClubId, version: 3, changes },
    ]);
  }
  function conflict(latest: Partial<typeof club>) {
    const latestClub = { ...club, ...latest, version: 4 };
    fetchMock
      .mockResponseOnce(async (request) => {
        club = latestClub;
        writes.push(await request.json());
        return {
          status: 409,
          body: JSON.stringify({ statuscode: '100-1' }),
          headers: { 'Content-Type': 'application/json' },
        };
      })
      .mockResponseOnce(JSON.stringify({ data: { club: latestClub } }), {
        headers: { 'Content-Type': 'application/json' },
      });
  }
  return { user, save, writes, conflict };
}

it.each([375, 390, 500, 501, 700, 701, 1280])(
  '%ipx에서 분류를 직접 선택해야 중동만 전송한다',
  async (width) => {
    const { user, save, writes } = openEditor(width, '');
    const radio = screen.getByRole('radio', { name: '중앙동아리' });
    expect(radio).not.toBeChecked();
    expect(screen.queryByText(/과동아리/)).not.toBeInTheDocument();
    radio.focus();
    await user.keyboard(' ');
    expect(radio).toBeChecked();
    expect(writes).toHaveLength(0);
    await save({ division: '중동' });
  },
);

describe.each([390, 1280])('%ipx 기존 분류 보존', (width) => {
  it.each([null, undefined, '', '중동', '과동', '기타유형'])(
    '%s에서 한줄소개만 수정한다',
    async (division) => {
      const { user, save } = openEditor(width, division);
      if (division && division !== '중동') {
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
        expect(
          screen.getByText(division === '과동' ? '과동아리' : division),
        ).toBeInTheDocument();
      } else {
        const radio = screen.getByRole('radio', { name: '중앙동아리' });
        expect((radio as HTMLInputElement).checked).toBe(division === '중동');
      }
      await user.type(
        screen.getByPlaceholderText('한줄소개를 입력해주세요'),
        '한줄',
      );
      await save({ introduction: '한줄' });
    },
  );
});

it('모바일 자유태그 단독 저장은 미저장 분류를 제외하고 선택을 유지한다', async () => {
  const { user, writes } = openEditor(390, '');
  await user.click(screen.getByRole('radio', { name: '중앙동아리' }));
  const tagField = screen.getByText('자유태그 (5자이내)').parentElement!;
  await user.click(within(tagField).getByRole('button'));
  await user.type(screen.getAllByPlaceholderText('태그추가')[0], '사진');
  await user.click(screen.getByRole('button', { name: '저장하기' }));
  await waitFor(() =>
    expect(writes).toEqual([
      { expectedClubId: adminClubId, version: 3, changes: { tags: ['사진'] } },
    ]),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: '저장하기' })).toBeEnabled(),
  );
  expect(screen.getByRole('radio', { name: '중앙동아리' })).toBeChecked();
});

const radio = () => screen.getByRole('radio', { name: '중앙동아리' });
const cancel = () => screen.getByRole('button', { name: '선택 취소' });
const saveButton = () => screen.getByRole('button', { name: '저장하기' });
const intro = () => screen.getByPlaceholderText('한줄소개를 입력해주세요');

describe.each([390, 1280])('%ipx 분류 선택 취소와 동시 수정', (width) => {
  it('선택을 취소하면 미입력 상태로 돌아가고 저장할 변경이 없다', async () => {
    const { user, writes } = openEditor(width, null);
    expect(saveButton()).toBeDisabled();
    await user.click(radio());
    expect(saveButton()).toBeEnabled();
    await user.click(cancel());
    expect(radio()).not.toBeChecked();
    expect(radio()).toHaveFocus();
    expect(saveButton()).toBeDisabled();
    expect(writes).toHaveLength(0);
  });
  it('다른 초안은 취소하지 않고 분류만 전송에서 제외한다', async () => {
    const { user, save } = openEditor(width, '');
    await user.type(intro(), '유지');
    await user.click(radio());
    await user.click(cancel());
    expect(saveButton()).toBeEnabled();
    await save({ introduction: '유지' });
  });
  it('저장 중에는 취소할 수 없고 성공하면 취소가 사라진다', async () => {
    const { user } = openEditor(width, '');
    let finish!: () => void;
    const waiting = new Promise<void>((resolve) => {
      finish = resolve;
    });
    fetchMock.mockResponseOnce(async () => {
      await waiting;
      return {
        body: JSON.stringify({
          data: {
            club: {
              id: adminClubId,
              version: 4,
              division: '중동',
              name: '사진',
              category: '학술',
            },
          },
        }),
        headers: { 'Content-Type': 'application/json' },
      };
    });
    await user.click(radio());
    await user.click(saveButton());
    try {
      expect(cancel()).toBeDisabled();
      expect(saveButton()).toBeDisabled();
    } finally {
      finish();
    }
    await waitFor(() => expect(screen.queryByText('선택 취소')).toBeNull());
    expect(radio()).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });
  it('동일한 분류를 먼저 저장한 경우 중복 저장과 취소를 막는다', async () => {
    const { user, conflict, writes } = openEditor(width, '');
    conflict({ division: '중동' });
    await user.click(radio());
    await user.click(saveButton());
    await waitFor(() =>
      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining('다른 관리자'),
      ),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('선택 취소')).toBeNull();
    expect(radio()).toBeChecked();
    expect(saveButton()).toBeDisabled();
    expect(writes).toHaveLength(1);
  });
  it('충돌 후 최신 과동 분류를 선택하면 한줄소개만 재시도한다', async () => {
    const { user, conflict, writes } = openEditor(width, '');
    conflict({ division: '과동' });
    await user.type(intro(), '내 소개');
    await user.click(radio());
    await user.click(saveButton());
    await user.click(await screen.findByText('최신 내용 사용'));
    expect(screen.getByText('과동아리')).toBeInTheDocument();
    expect(screen.queryByText('선택 취소')).toBeNull();
    expect(intro()).toHaveValue('내 소개');
    expect(writes).toHaveLength(1);
    await user.click(saveButton());
    await waitFor(() =>
      expect(writes[1]).toEqual({
        expectedClubId: adminClubId,
        version: 4,
        changes: { introduction: '내 소개' },
      }),
    );
  });
});

it('자유태그만 재시도한 뒤에도 미저장 분류를 취소할 수 있다', async () => {
  const { user, conflict, writes } = openEditor(390, '');
  conflict({ name: '갱신' });
  await user.click(radio());
  await user.click(
    within(screen.getByText('자유태그 (5자이내)').parentElement!).getByRole(
      'button',
    ),
  );
  await user.type(screen.getAllByPlaceholderText('태그추가')[0], '사진');
  await user.click(saveButton());
  await user.click(
    await screen.findByRole('button', { name: '자유태그만 저장' }),
  );
  await waitFor(() => expect(cancel()).toBeEnabled());
  expect(writes).toEqual(
    [3, 4].map((version) => ({
      expectedClubId: adminClubId,
      version,
      changes: { tags: ['사진'] },
    })),
  );
  await user.click(cancel());
  expect(saveButton()).toBeDisabled();
});

it.each([390, 1280])(
  '#2715 %ipx 계정 전환 시 저장을 막고 원래 계정을 확인한 뒤에만 초안을 재개한다',
  async (width) => {
    const { user, writes, save } = openEditor(width);
    await user.type(intro(), '원래 초안');
    const changeSession = (token: string) => {
      const key = STORAGE_KEYS.ACCESS_TOKEN;
      const oldValue = localStorage.getItem(key);
      localStorage.setItem(key, token);
      fireEvent(
        window,
        new StorageEvent('storage', { key, oldValue, newValue: token }),
      );
    };
    changeSession('other');
    expect(saveButton()).toBeDisabled();
    const check = screen.getByRole('button', { name: '계정 확인' });
    const verify = (clubId: string) =>
      fetchMock.mockResponseOnce(JSON.stringify({ data: { clubId } }), {
        headers: { 'Content-Type': 'application/json' },
      });
    verify('bbbbbbbbbbbbbbbbbbbbbbbb');
    await user.click(check);
    expect(await screen.findByRole('alert')).toHaveTextContent(/일치하지/);
    expect(saveButton()).toBeDisabled();
    changeSession('back');
    verify(adminClubId);
    await user.click(check);
    await waitFor(() =>
      expect(screen.queryByText('계정 확인이 필요해요')).toBeNull(),
    );
    expect(intro()).toHaveValue('원래 초안');
    expect(writes).toHaveLength(0);
    await save({ introduction: '원래 초안' });
  },
);
