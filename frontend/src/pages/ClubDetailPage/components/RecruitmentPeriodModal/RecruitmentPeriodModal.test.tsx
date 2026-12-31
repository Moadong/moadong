import { act } from '@testing-library/react';
import {
  retryRotation,
  sessionRevision,
  startSession,
} from '@/apis/auth/adminSession';
import { queryKeys } from '@/constants/queryKeys';
import { useVerifiedAdminClubId } from '@/hooks/Queries/useVerifiedAdminClubId';
import { adminClubId, signInAdmin } from '@/mocks/adminSession';
import { queryClient } from '@/queryClient';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import fetchMock from 'jest-fetch-mock';
import { ThemeProvider } from 'styled-components';
import {
  extendedRecruitmentEnd,
  mockRecruitmentServer,
  recruitmentClubMock,
  recruitmentJsonResponse,
  recruitmentPatchWrite,
  toRecruitmentDetailMock,
} from '@/mocks/recruitment';
import { theme } from '@/styles/theme';
import type { ClubDetail } from '@/types/club';
import RecruitmentPeriodModal from './RecruitmentPeriodModal';

beforeEach(signInAdmin);

jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => jest.fn());

// 2030-10-05 12:00:42.590 KST
const NOW = new Date('2030-10-05T03:00:42.590Z');
const confirmButton = () => screen.getByRole('button', { name: '확인' });

function openModal(initial: Partial<ClubDetail> = {}, isAdminVerified = true) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const onClose = jest.fn();
  const onSuccess = jest.fn();
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <RecruitmentPeriodModal
          isOpen
          isAdminVerified={isAdminVerified}
          onClose={onClose}
          onSuccess={onSuccess}
          clubDetail={
            {
              ...toRecruitmentDetailMock(recruitmentClubMock),
              ...initial,
            } as ClubDetail
          }
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  const save = async () => {
    fireEvent.click(confirmButton());
    await waitFor(() => expect(client.isMutating()).toBe(0));
  };
  return Object.assign(save, { onClose, onSuccess });
}

function extendPeriod() {
  fireEvent.change(screen.getByLabelText('기간 연장 일수'), {
    target: { value: '3' },
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  fetchMock.resetMocks();
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const modalRoot = document.createElement('div');
  modalRoot.id = 'modal-root';
  document.body.replaceChildren(modalRoot);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
describe('RecruitmentPeriodModal', () => {
  it('#2715 관리자 권한 확인 전에는 기간 변경을 잠근다', () => {
    openModal({}, false);
    expect(screen.getByText('계정 확인이 필요해요')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '확인' }),
    ).not.toBeInTheDocument();
  });

  it('조기 마감일이 지금 마감일보다 늦으면 저장할 수 없다', () => {
    openModal({ recruitmentEnd: '2030.10.06 23:59' });

    fireEvent.change(screen.getByLabelText('조기 마감 일수'), {
      target: { value: '30' },
    });

    expect(confirmButton()).toBeDisabled();
    expect(screen.getByText('→ 10월 6일 전이어야 해요')).toHaveAttribute(
      'aria-live',
      'polite',
    );
  });

  it('지금 마감일보다 이른 조기 마감은 오늘부터 N일 뒤로 저장한다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer();

    fireEvent.change(screen.getByLabelText('조기 마감 일수'), {
      target: { value: '3' },
    });
    await save();
    expect(api.read().recruitmentEnd).toBe('2030-10-08T03:00:42.590Z');
  });

  it('일수 없이 상시 모집을 해제하면 지난 시작일이 아니라 지금으로 마감한다', async () => {
    const api = mockRecruitmentServer();
    const save = openModal({
      recruitmentStatus: 'ALWAYS',
      recruitmentStart: '2026.03.01 00:00',
      recruitmentEnd: '2999.03.01 00:00',
    });

    fireEvent.click(screen.getByRole('button', { name: '상시 모집 해제' }));
    await save();
    expect(api.read().recruitmentEnd).toBe(NOW.toISOString());
  });

  it('상시 모집 토글의 선택 상태를 보조 기술에 알린다', () => {
    openModal();
    const toggle = screen.getByRole('button', { name: '상시 모집으로 전환' });

    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('저장에 실패하면 알린다', async () => {
    fetchMock.mockResponseOnce(async () => recruitmentJsonResponse({}, 500));
    const save = openModal();

    fireEvent.change(screen.getByLabelText('기간 연장 일수'), {
      target: { value: '3' },
    });
    await save();

    expect(window.alert).toHaveBeenCalledWith(
      '모집 기간 변경에 실패했어요. 다시 시도해주세요.',
    );
  });
});

describe('#2694 모집 기간 단독 저장과 충돌', () => {
  it('모달에서 종료일만 바꿔도 기간 한 쌍만 전송한다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer();
    extendPeriod();
    await save();
    expect(api.writes).toEqual([
      recruitmentPatchWrite({
        recruitmentStart: recruitmentClubMock.recruitmentStart,
        recruitmentEnd: extendedRecruitmentEnd,
      }),
    ]);
  });
  it('모달에서 기간을 바꿔도 먼저 저장된 모집 대상을 덮어쓰지 않는다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer({ recruitmentTarget: '신입생' });
    extendPeriod();
    await save();
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      version: 13,
      recruitmentTarget: '신입생',
    });
    expect(api.writes.map((w) => w.status)).toEqual([409]);
  });
  it('다른 관리자가 시작일을 바꾼 뒤 모달에서 종료일을 연장해도 기존 기간을 덮어쓰지 않는다', async () => {
    const save = openModal();
    const recruitmentStart = '2030-10-02T00:00:00.000Z';
    const api = mockRecruitmentServer({ recruitmentStart });
    extendPeriod();
    await save();
    expect(api.read()).toEqual({
      ...recruitmentClubMock,
      version: 13,
      recruitmentStart,
    });
    expect(api.writes.map((w) => w.status)).toEqual([409]);
  });
  it('기간 충돌에서 내 초안을 유지하면 최신 마감일에 일수를 다시 더하지 않는다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer({
      recruitmentEnd: '2030-10-11T09:00:00.000Z',
    });
    extendPeriod();
    await save();
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    fireEvent.click(screen.getByRole('button', { name: '내 초안 유지' }));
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
  });
  it('모달에서 충돌 선택을 닫은 뒤 확인해도 선택 없이 덮어쓰지 않는다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer({
      recruitmentEnd: '2030-10-11T09:00:00.000Z',
    });
    extendPeriod();
    await save();
    fireEvent.keyDown(document, { key: 'Escape' });
    await save();
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    fireEvent.click(screen.getByRole('button', { name: '최신 내용 사용' }));
    expect(api.writes).toHaveLength(1);
  });
  it('모달에서 통신 오류 후에도 연장 일수와 조회 버전을 유지한다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer();
    fetchMock.mockRejectOnce(new TypeError('network unavailable'));
    extendPeriod();
    await save();
    expect(screen.getByLabelText('기간 연장 일수')).toHaveValue('3');
    expect(api.writes).toHaveLength(0);
    await save();
    expect(api.writes).toEqual([
      recruitmentPatchWrite({
        recruitmentStart: recruitmentClubMock.recruitmentStart,
        recruitmentEnd: extendedRecruitmentEnd,
      }),
    ]);
  });

  it.each(['조기 마감', '상시 모집 해제'])(
    '%s 결과가 최신 값과 같은 분이면 선택이나 재저장 없이 닫는다',
    async (action) => {
      const early = action === '조기 마감';
      const save = openModal(
        early
          ? {}
          : { recruitmentStatus: 'ALWAYS', recruitmentEnd: '2999.10.01 09:00' },
      );
      const latestEnd = early
        ? '2030-10-08T03:00:16.101Z'
        : '2030-10-05T03:00:05.123Z';
      const api = mockRecruitmentServer({ recruitmentEnd: latestEnd });
      if (early)
        fireEvent.change(screen.getByLabelText('조기 마감 일수'), {
          target: { value: '3' },
        });
      else
        fireEvent.click(screen.getByRole('button', { name: '상시 모집 해제' }));
      await save();
      expect(api.writes.map((w) => w.status)).toEqual([409]);
      expect(
        screen.queryByRole('button', { name: '내 초안 유지' }),
      ).not.toBeInTheDocument();
      expect(save.onClose).toHaveBeenCalledTimes(1);
      expect(save.onSuccess).not.toHaveBeenCalled();
      expect(api.read().recruitmentEnd).toBe(latestEnd);
    },
  );

  it('다른 분으로 충돌하면 내 초안을 선택해도 원래 계산한 초와 밀리초를 보존한다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer({
      recruitmentEnd: '2030-10-08T03:01:00.000Z',
    });
    fireEvent.change(screen.getByLabelText('조기 마감 일수'), {
      target: { value: '3' },
    });
    await save();
    fireEvent.click(screen.getByRole('button', { name: '내 초안 유지' }));
    expect(api.writes).toHaveLength(1);
    await save();
    expect(api.writes[1]).toEqual(
      recruitmentPatchWrite(
        {
          recruitmentStart: recruitmentClubMock.recruitmentStart,
          recruitmentEnd: '2030-10-08T03:00:42.590Z',
        },
        13,
      ),
    );
  });
});

describe('#2715 모집 기간 저장 대상', () => {
  it('기간 연장은 모달을 열 때 조회한 동아리와 기간 한 쌍만 보낸다', async () => {
    const id = adminClubId;
    const writes: unknown[] = [];
    fetchMock.mockResponse(async (request) => {
      if (request.url.endsWith('/auth/user/find/club'))
        return recruitmentJsonResponse({ data: { clubId: id } });
      if (request.method !== 'PATCH') return recruitmentJsonResponse({}, 405);
      writes.push(await request.json());
      return recruitmentJsonResponse({
        data: {
          club: {
            ...recruitmentClubMock,
            id,
            version: 13,
            recruitmentEnd: extendedRecruitmentEnd,
          },
        },
      });
    });
    const save = openModal({ id });
    extendPeriod();
    await save();
    expect(writes).toEqual([
      {
        expectedClubId: id,
        version: 12,
        changes: {
          recruitmentStart: '2030-10-01T00:00:00.000Z',
          recruitmentEnd: '2030-10-13T09:00:00.000Z',
        },
      },
    ]);
  });
});

const sessionToken = (n: number) =>
  'mock.' + btoa(JSON.stringify({ sub: 'A', n })) + '.mock';

async function failRotation() {
  fetchMock.mockResponseOnce('{}', { status: 503 });
  localStorage.setItem('adminTokenRotation', 'next');
  localStorage.setItem('accessToken', sessionToken(2));
  await act(async () => {
    await retryRotation();
  });
}

const retryLogin = () =>
  screen.getByRole('button', { name: '로그인 상태 다시 확인' });
const ownerResponse = async () =>
  recruitmentJsonResponse({ data: { clubId: adminClubId } });

function VerifiedPeriod() {
  const { isSuccess, data } = useVerifiedAdminClubId(adminClubId);
  return (
    <RecruitmentPeriodModal
      isOpen
      isAdminVerified={isSuccess && data === adminClubId}
      onClose={jest.fn()}
      onSuccess={jest.fn()}
      clubDetail={toRecruitmentDetailMock(recruitmentClubMock) as ClubDetail}
    />
  );
}

describe('기간 편집 중 인증 재확인', () => {
  beforeEach(() => startSession(sessionToken(1), adminClubId));
  afterEach(() => queryClient.clear());

  it.each([299999, 300000, 300001])(
    '권한 조회 후 %i ms에 복귀해도 로그인 확인부터 재시도하고 초안을 유지한다',
    async (elapsed) => {
      const key = queryKeys.auth.adminClubId(adminClubId, sessionRevision());
      queryClient.setQueryData(key, adminClubId);
      render(
        <QueryClientProvider client={queryClient}>
          <ThemeProvider theme={theme}>
            <VerifiedPeriod />
          </ThemeProvider>
        </QueryClientProvider>,
      );
      extendPeriod();
      await failRotation();
      jest.setSystemTime(NOW.getTime() + elapsed);
      await act(async () => {
        window.dispatchEvent(new Event('visibilitychange'));
        await jest.advanceTimersByTimeAsync(5);
      });
      const stale = elapsed >= 300000;
      expect(queryClient.getQueryState(key)?.status).toBe(
        stale ? 'error' : 'success',
      );
      expect(
        screen.queryByText('계정 확인이 필요해요'),
      ).not.toBeInTheDocument();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      fetchMock.mockResponse(ownerResponse);
      fireEvent.click(retryLogin());
      await waitFor(() =>
        expect(screen.getByLabelText('기간 연장 일수')).toHaveValue('3'),
      );
      expect(queryClient.getQueryState(key)?.status).toBe('success');
      expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(
        stale ? ['POST', 'POST', 'POST'] : ['POST', 'POST'],
      );
    },
  );

  it('인증 안내에서 누른 Esc를 복구 후에도 계속 누르면 초안을 유지하고 새 Esc만 닫는다', async () => {
    const save = openModal();
    extendPeriod();
    await failRotation();
    fireEvent.keyDown(retryLogin(), { key: 'Escape' });
    fetchMock.mockResponseOnce(ownerResponse);
    fireEvent.click(retryLogin());
    const field = await screen.findByLabelText('기간 연장 일수');
    fireEvent.keyDown(field, { key: 'Escape', repeat: true });
    fireEvent.keyUp(field, { key: 'Escape' });
    expect(save.onClose).not.toHaveBeenCalled();
    expect(field).toHaveValue('3');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(save.onClose).toHaveBeenCalledTimes(1);
  });

  it('충돌 중 재확인에 실패해도 선택을 보류하고 복구 후 원래 제안만 저장한다', async () => {
    const save = openModal();
    const api = mockRecruitmentServer({
      recruitmentEnd: '2030-10-11T09:00:00.000Z',
    });
    extendPeriod();
    await save();
    const choice = () => screen.getByRole('button', { name: '내 초안 유지' });
    expect(choice()).toBeVisible();
    await failRotation();
    expect(screen.queryByText('내 초안 유지')).not.toBeInTheDocument();
    fireEvent.keyDown(retryLogin(), { key: 'Escape' });
    fetchMock.mockResponseOnce(ownerResponse);
    fireEvent.click(retryLogin());
    await waitFor(() => expect(choice()).toBeVisible());
    fireEvent.keyDown(choice(), { key: 'Escape', repeat: true });
    fireEvent.keyUp(document, { key: 'Escape' });
    expect(choice()).toBeVisible();
    expect(api.writes.map((w) => w.status)).toEqual([409]);
    fireEvent.click(choice());
    expect(api.writes).toHaveLength(1);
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
  });
});
