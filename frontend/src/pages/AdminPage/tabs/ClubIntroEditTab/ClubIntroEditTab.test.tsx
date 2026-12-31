import { adminClubId, signInAdmin } from '@/mocks/adminSession';
import '@testing-library/jest-dom';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { ADMIN_EVENT } from '@/constants/eventName';
import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import { theme } from '@/styles/theme';
import ClubIntroEditTab from './ClubIntroEditTab';
import { AWARD_BUTTON_OVERLAP } from './constants';

beforeEach(signInAdmin);
jest.mock('@/constants/api', () => ({
  __esModule: true,
  default: 'https://test.invalid',
}));

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);
jest.mock(
  '@/assets/images/icons/add_large_icon.svg',
  () => 'add_large_icon.svg',
);
jest.mock(
  '@/assets/images/icons/close_circle_icon.svg',
  () => 'close_circle_icon.svg',
);
jest.mock(
  '@/assets/images/icons/right_arrow_icon.svg',
  () => 'right_arrow_icon.svg',
);
jest.mock('@/assets/images/icons/selectArrow.svg', () => 'selectArrow.svg');

const mockUpdate = jest.fn();
let mockPending = false;
const mockTrack = jest.fn();
jest.mock('@/hooks/Queries/useClub', () => ({
  useUpdateClubDetail: () => ({ mutate: mockUpdate, isPending: mockPending }),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => mockTrack);
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());
jest.mock('@/utils/webviewBridge', () => ({ requestNavigateBack: jest.fn() }));

const widthBefore = window.innerWidth;
afterEach(() => {
  mockPending = false;
  window.innerWidth = widthBefore;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const description = {
  introDescription: '소개',
  activityDescription: '활동',
  awards: [],
  idealCandidate: { tags: ['사진'], content: '지원자' },
  benefits: '대여',
  faqs: [{ id: 'faq', question: '질문', answer: '답변' }],
};
let initialDescription: object;
function succeed(index: number) {
  const [patch, callbacks] = mockUpdate.mock.calls[index];
  callbacks.onSuccess({
    kind: 'saved',
    club: {
      id: adminClubId,
      version: patch.version + 1,
      description: { ...initialDescription, ...patch.changes.description },
    },
  });
}
function setup(
  width: number,
  awards: unknown[] = [],
  saved: Partial<typeof description> = {},
) {
  initialDescription = { ...description, ...saved, awards };
  window.innerWidth = width;
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <Routes>
            <Route
              element={
                <Outlet
                  context={{
                    id: adminClubId,
                    version: 12,
                    description: { ...description, ...saved, awards },
                  }}
                />
              }
            >
              <Route index element={<ClubIntroEditTab />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return screen.getByRole('button', { name: '저장하기' });
}

it.each([700, 701])(
  '%ipx에서 네 입력란의 한도, 저장 조건과 실패 후 재시도를 유지한다',
  async (width) => {
    const user = userEvent.setup();
    const save = setup(width);
    expect(
      screen.getByRole('link', {
        name: '운영진 문의, 카카오 오픈채팅 새 창 열기',
      }),
    ).toHaveAttribute('href', ADMIN_CONTACT_OPEN_CHAT_URL);
    expect(save).toHaveProperty('disabled', width === 700);
    const intro = screen.getByLabelText('동아리를 소개할게요');
    const activity = screen.getByLabelText('이런 활동을 해요');
    const candidate = screen.getByLabelText('이런 사람이 오면 좋아요');
    const benefits = screen.getByLabelText('부원이 되면 이런 혜택이 있어요');
    expect(intro).toHaveAttribute('maxlength', '500');
    expect(activity).toHaveAttribute('maxlength', '1000');
    expect(candidate).toHaveAttribute('maxlength', '700');
    expect(benefits).toHaveAttribute('maxlength', '1000');
    expect(intro).toHaveAccessibleDescription('2 / 500');
    await user.type(activity, '{Enter}출사');
    expect(activity).toHaveAccessibleDescription('5 / 1000');
    expect(mockUpdate).not.toHaveBeenCalled();
    fireEvent.change(candidate, { target: { value: '사진 초보' } });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(mockTrack).toHaveBeenCalledWith(
      ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED,
      { section: 'intro' },
    );
    expect(mockUpdate.mock.calls[0][0].changes.description).toEqual({
      activityDescription: '활동\n출사',
      idealCandidate: { content: '사진 초보' },
    });
    act(() => mockUpdate.mock.calls[0][1].onError(new Error('실패')));
    expect(window.alert).toHaveBeenCalledWith(
      '동아리 상세 정보 수정에 실패했습니다: 실패',
    );
    expect(candidate).toHaveValue('사진 초보');
    await user.click(save);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    act(() => succeed(1));
    expect(window.alert).toHaveBeenLastCalledWith(
      '동아리 상세 정보가 성공적으로 수정되었습니다.',
    );
    expect(save).toHaveProperty('disabled', width === 700);
  },
);

it('모바일에서 지우기와 원복, 수상 편집 왕복 및 PC 전환 후에도 값을 보존한다', async () => {
  const user = userEvent.setup();
  const save = setup(375);
  const label = '이런 사람이 오면 좋아요';
  const input = screen.getByLabelText(label);
  await user.click(input);
  await user.click(screen.getByRole('button', { name: label + ' 지우기' }));
  expect(input).toHaveFocus();
  expect(input).toHaveAccessibleDescription('0 / 700');
  expect(save).toBeEnabled();
  fireEvent.change(input, { target: { value: '지원자' } });
  expect(save).toBeDisabled();
  fireEvent.change(input, { target: { value: '누구나' } });
  await user.click(screen.getByText('없음'));
  await user.click(screen.getByRole('button', { name: '뒤로가기' }));
  expect(screen.getByLabelText(label)).toHaveValue('누구나');
  window.innerWidth = 701;
  fireEvent(window, new Event('resize'));
  const pc = screen.getByLabelText(label);
  expect(pc).toHaveValue('누구나');
  await user.click(pc);
  expect(screen.queryByRole('button', { name: label + ' 지우기' })).toBeNull();
  await user.click(screen.getByRole('button', { name: '저장하기' }));
  expect(
    mockUpdate.mock.calls[0][0].changes.description.idealCandidate,
  ).toEqual({
    content: '누구나',
  });
});

describe.each([700, 701])('%ipx 소개 정보 장문 보호', (width) => {
  it.each([
    ['동아리를 소개할게요', 500],
    ['이런 활동을 해요', 1000],
    ['이런 사람이 오면 좋아요', 700],
    ['부원이 되면 이런 혜택이 있어요', 1000],
  ] as const)(
    '%s의 기본 한도 %i자까지 입력하고 초과 글자는 막는다',
    async (label, limit) => {
      const user = userEvent.setup();
      setup(width);
      const field = screen.getByLabelText(label);
      await user.clear(field);
      const near = '가'.repeat(limit - 3) + '🙂';
      await user.paste(near);
      expect(field).toHaveAccessibleDescription(`${limit - 1} / ${limit}`);
      await user.keyboard('끝');
      expect(field).toHaveValue(near + '끝');
      await user.keyboard('더');
      expect(field).toHaveValue(near + '끝');
    },
  );

  it('기존 300자 소개에서 한 글자를 선택해 교체하면 앞뒤 원문이 보존된다', async () => {
    const user = userEvent.setup();
    const tail = '가'.repeat(298);
    setup(width, [], { introDescription: '앞원' + tail });
    const intro =
      screen.getByLabelText<HTMLTextAreaElement>('동아리를 소개할게요');
    await user.click(intro);
    intro.setSelectionRange(1, 2);
    await user.keyboard('새');
    expect(intro).toHaveValue('앞새' + tail);
    expect(intro).toHaveAccessibleDescription('300 / 500');
  });

  it.each([
    ['동아리를 소개할게요', 600],
    ['이런 활동을 해요', 1100],
    ['이런 사람이 오면 좋아요', 800],
    ['부원이 되면 이런 혜택이 있어요', 1200],
  ] as const)(
    '%s에서 저장된 길이 %i까지 교체할 수 있고 더 늘릴 수 없다',
    async (label, length) => {
      const user = userEvent.setup();
      setup(width, [], {
        introDescription: '가'.repeat(600),
        activityDescription: '가'.repeat(1100),
        idealCandidate: {
          ...description.idealCandidate,
          content: '가'.repeat(800),
        },
        benefits: '가'.repeat(1200),
      });
      const field = screen.getByLabelText<HTMLTextAreaElement>(label);
      expect(field).toHaveValue('가'.repeat(length));
      await user.click(field);
      field.setSelectionRange(length - 2, length);
      await user.paste('🙂');
      const replaced = '가'.repeat(length - 2) + '🙂';
      expect(field).toHaveValue(replaced);
      await user.keyboard('나');
      expect(field).toHaveValue(replaced);
      expect(field).toHaveAccessibleDescription(`${length} / ${length}`);
    },
  );

  it('저장 전에는 삭제한 분량을 다시 입력할 수 있다', async () => {
    const user = userEvent.setup();
    setup(width, [], { introDescription: '가'.repeat(600) });
    const intro =
      screen.getByLabelText<HTMLTextAreaElement>('동아리를 소개할게요');
    await user.click(intro);
    intro.setSelectionRange(550, 600);
    await user.keyboard('{Backspace}');
    expect(intro).toHaveValue('가'.repeat(550));
    await user.paste('나'.repeat(50));
    expect(intro).toHaveValue('가'.repeat(550) + '나'.repeat(50));
  });

  it('600자를 550자로 줄여 저장하다 실패하면 600자까지 다시 입력할 수 있다', async () => {
    const user = userEvent.setup();
    const save = setup(width, [], { introDescription: '가'.repeat(600) });
    const intro = screen.getByLabelText('동아리를 소개할게요');
    fireEvent.change(intro, { target: { value: '가'.repeat(550) } });
    await user.click(save);
    act(() => mockUpdate.mock.calls[0][1].onError(new Error('저장 실패')));
    expect(intro).toHaveValue('가'.repeat(550));
    expect(save).toBeEnabled();
    await user.click(intro);
    await user.paste('나'.repeat(50));
    expect(intro).toHaveValue('가'.repeat(550) + '나'.repeat(50));
  });

  it.each([
    [550, 550],
    [480, 500],
  ])(
    '600자를 %i자로 저장하면 %i자까지만 다시 입력할 수 있다',
    async (saved, limit) => {
      const user = userEvent.setup();
      const save = setup(width, [], { introDescription: '가'.repeat(600) });
      const intro = screen.getByLabelText('동아리를 소개할게요');
      fireEvent.change(intro, { target: { value: '가'.repeat(saved) } });
      await user.click(save);
      expect(
        mockUpdate.mock.calls[0][0].changes.description.introDescription,
      ).toBe('가'.repeat(saved));
      act(() => succeed(0));
      expect(intro).toHaveAccessibleDescription(`${saved} / ${limit}`);
      await user.click(intro);
      if (saved < limit) await user.paste('나'.repeat(limit - saved));
      await user.keyboard('다');
      expect(intro).toHaveValue(
        '가'.repeat(saved) + '나'.repeat(limit - saved),
      );
    },
  );
});

it('모바일 수상만 저장하면 미저장 소개와 기존 600자 한도를 유지한다', async () => {
  const user = userEvent.setup();
  const award = { year: 2024, semesterTerm: 'FIRST', achievements: ['기존'] };
  setup(390, [award], { introDescription: '가'.repeat(600) });
  const label = '동아리를 소개할게요';
  const shortened = '가'.repeat(550);
  fireEvent.change(screen.getByLabelText(label), {
    target: { value: shortened },
  });
  await user.click(button(/수상 내역 편집/));
  await user.type(screen.getByDisplayValue('기존'), '상');
  await user.click(button('저장하기'));
  expect(mockUpdate.mock.calls[0][0].changes.description).toEqual({
    awards: [{ ...award, achievements: ['기존상'] }],
  });
  act(() => succeed(0));
  expect(mockTrack).not.toHaveBeenCalledWith(
    ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED,
    expect.anything(),
  );
  expect(window.alert).not.toHaveBeenCalled();
  expect(screen.getByLabelText(label)).toHaveAccessibleDescription('550 / 600');
  expect(button('저장하기')).toBeEnabled();
});

it('마지막 수상 내역을 지운 뒤 저장에 실패하면 수상 오류를 안내하고 삭제한 초안을 유지한다', async () => {
  const user = userEvent.setup();
  setup(390, [{ year: 2024, semesterTerm: 'FIRST', achievements: ['기존'] }]);
  await user.click(button(/수상 내역 편집/));
  await user.click(button(/학기 삭제/));
  await user.click(button('저장하기'));
  expect(mockUpdate.mock.calls[0][0].changes.description.awards).toEqual([]);
  act(() => mockUpdate.mock.calls[0][1].onError(new Error('실패')));
  expect(window.alert).toHaveBeenCalledWith(
    '수상 내역 수정에 실패했습니다: 실패',
  );
  expect(mockTrack).not.toHaveBeenCalledWith(
    ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED,
    expect.anything(),
  );
  expect(screen.queryByText('기존')).not.toBeInTheDocument();
  expect(button('저장하기')).toBeEnabled();
});

it('저장 중에는 이전 목록으로 수상 편집을 열 수 없고 충돌 후 최신 목록을 연다', async () => {
  const user = userEvent.setup();
  const award = { year: 2024, semesterTerm: 'FIRST', achievements: ['기존'] };
  const save = setup(390, [award]);
  const input = screen.getByLabelText('동아리를 소개할게요');
  fireEvent.change(input, { target: { value: '내 소개' } });
  await user.click(save);
  mockPending = true;
  fireEvent.change(input, { target: { value: '내 소개 추가' } });
  expect(button(/수상 내역 편집/)).toBeDisabled();
  await user.click(button(/수상 내역 편집/));
  expect(screen.queryByDisplayValue('기존')).toBeNull();
  mockPending = false;
  act(() =>
    mockUpdate.mock.calls[0][1].onSuccess({
      kind: 'conflict',
      club: {
        id: adminClubId,
        version: 13,
        description: {
          ...description,
          awards: [{ ...award, achievements: ['최신'] }],
        },
      },
    }),
  );
  expect(input).toHaveValue('내 소개 추가');
  await user.click(button(/수상 내역 편집/));
  expect(screen.getByDisplayValue('최신')).toBeInTheDocument();
  expect(button('저장하기')).toBeDisabled();
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});

it.each([700, 701])(
  '%ipx에서 저장 중 다시 늘린 초안이 새 한도를 넘으면 원문을 보존하고 재전송을 막는다',
  async (width) => {
    const user = userEvent.setup();
    const save = setup(width, [], { introDescription: '가'.repeat(600) });
    const intro =
      screen.getByLabelText<HTMLTextAreaElement>('동아리를 소개할게요');
    fireEvent.change(intro, { target: { value: '가'.repeat(550) } });
    await user.click(save);
    const draft = '가'.repeat(580);
    fireEvent.change(intro, { target: { value: draft } });
    act(() => succeed(0));
    expect(intro).toHaveValue(draft);
    await user.click(save);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(intro).toHaveAccessibleDescription(/580 \/ 550/);
    await user.click(intro);
    intro.setSelectionRange(0, 1);
    await user.keyboard('나');
    expect(intro).toHaveValue('나' + '가'.repeat(579));
    fireEvent.change(intro, { target: { value: '나'.repeat(550) } });
    await user.click(save);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
  },
);

describe('소개 입력란의 상하단 가림', () => {
  const bounds = (el: Element, start: number, end: number) =>
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      left: 20,
      right: 300,
      top: start,
      bottom: end,
      height: end - start,
    } as DOMRect);

  async function settleViewport() {
    for (let i = 0; i < 5; i++) await nextFrame();
  }
  const nextFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  it('화면에 보이는 FAQ 답변은 라벨이 연결되어도 이동하지 않는다', async () => {
    const save = setup(320);
    const answer = screen.getByDisplayValue('답변');
    expect(screen.getByLabelText('FAQ 1번 답변')).toBe(answer);
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    bounds(save.parentElement!, 488, 568);
    const row = answer.closest('[data-intro-scroll]')!;
    bounds(row, 300, 376);
    act(() => answer.focus());
    fireEvent(document, new Event('selectionchange'));
    await nextFrame();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('큰 FAQ 답변은 카드 전체 대신 편집 중인 줄을 보정한다', async () => {
    const save = setup(320);
    const field = screen.getByDisplayValue('답변');
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    bounds(document.querySelector('header')!, 0, 48);
    bounds(save.parentElement!, 208, 288);
    bounds(field.closest('[data-intro-scroll]')!, 87, 513);
    bounds(field, 100, 500);
    field.style.lineHeight = '24px';
    jest
      .spyOn(HTMLSpanElement.prototype, 'getClientRects')
      .mockReturnValue([{ top: 122, height: 20 }] as unknown as DOMRectList);
    act(() => field.focus());
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 48);
  });

  it('추가한 FAQ 질문과 답변을 표시 영역이 줄어들 때만 보정한다', async () => {
    const save = setup(320);
    fireEvent.click(screen.getByText('FAQ 추가'));
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    for (const placeholder of ['질문을 입력해주세요', '답변을 입력해주세요']) {
      const field = screen.getAllByPlaceholderText(placeholder)[1];
      bounds(save.parentElement!, 488, 568);
      const row = field.closest('[data-intro-scroll]')!;
      bounds(row, 320, 362);
      act(() => field.focus());
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
      bounds(save.parentElement!, 300, 380);
      fireEvent(window, new Event('resize'));
      await nextFrame();
      expect(scroll).toHaveBeenCalledWith(0, 74);
      scroll.mockClear();
    }
  });

  it('학기 추가 버튼 위로 입력란 한 줄이 들어가지 않을 때만 오른쪽 공간을 확보한다', async () => {
    setup(320);
    fireEvent.click(screen.getByText('없음'));
    fireEvent.click(screen.getByText('학기 추가'));
    fireEvent.click(screen.getByText('추가하기'));
    const add = screen.getByRole('button', { name: '학기 추가' });
    const save = screen.getByRole('button', { name: '저장하기' });
    const field = screen.getByPlaceholderText('수상내역을 입력하세요');
    const row = field.parentElement!;
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    bounds(document.querySelector('header')!, 0, 48);
    bounds(row, 75, 127);
    bounds(field, 90, 112.4);
    const resize = async (height: number, left = 252) => {
      bounds(save.parentElement!, height - 80, height);
      jest.spyOn(add, 'getBoundingClientRect').mockReturnValue({
        left,
        right: left + 48,
        top: height - 149,
        bottom: height - 101,
      } as DOMRect);
      fireEvent(window, new Event('resize'));
      await nextFrame();
    };
    const inset = () => row.style.getPropertyValue(AWARD_BUTTON_OVERLAP);
    act(() => field.focus());
    await resize(219);
    expect(inset()).toBe('48px');
    expect(scroll).not.toHaveBeenCalled();
    await resize(220);
    expect(inset()).toBe('');
    expect(scroll).toHaveBeenCalledWith(0, 42);
    await resize(219, 310);
    expect(inset()).toBe('');
    await resize(219);
    expect(inset()).toBe('48px');
    act(() => field.blur());
    expect(inset()).toBe('');
  });

  it('새 수상 내역 행이 학기 추가 버튼과 겹치면 그 위까지 이동한다', async () => {
    setup(320);
    fireEvent.click(screen.getByText('없음'));
    fireEvent.click(screen.getByText('학기 추가'));
    fireEvent.click(screen.getByText('추가하기'));
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const save = screen.getByRole('button', { name: '저장하기' });
    const add = screen.getByRole('button', { name: '학기 추가' });
    const field = screen.getByPlaceholderText('수상내역을 입력하세요');
    bounds(save.parentElement!, 208, 288);
    bounds(add, 139, 187);
    bounds(field.parentElement!, 125, 177);
    act(() => field.focus());
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 50);
    scroll.mockClear();
    bounds(field.parentElement!, 217, 269);
    fireEvent(window, new Event('resize'));
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 142);
  });

  describe('iPhone 수동 탐색', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    afterEach(() => {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    });
    function simulateIOS(offset: () => number) {
      const originalRect = HTMLDivElement.prototype.getBoundingClientRect;
      jest
        .spyOn(HTMLDivElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLDivElement) {
          if (
            this.style.position === 'fixed' &&
            this.style.visibility === 'hidden'
          )
            return { top: -offset() } as DOMRect;
          return originalRect.call(this);
        });
    }
    it('웹뷰가 포커스 위치를 보정한 뒤 반대로 스크롤하지 않는다', async () => {
      const { viewport, scroll } = await prepare();
      simulateIOS(() => viewport.offsetTop);
      const third = screen.getByLabelText('이런 사람이 오면 좋아요');
      third.style.lineHeight = '24px';
      viewport.offsetTop = 354;
      bounds(third.parentElement!, 214, 290);
      bounds(third, 215, 289);
      jest
        .spyOn(HTMLSpanElement.prototype, 'getClientRects')
        .mockReturnValue([
          { top: -339.2, height: 20 },
        ] as unknown as DOMRectList);
      act(() => third.focus());
      await settleViewport();
      expect(scroll.mock.calls).toEqual([]);
    });
    it('고정 요소 원점이 이동해도 긴 글의 현재 줄만 기준으로 삼는다', async () => {
      const { field, box, viewport, scroll } = await prepare();
      simulateIOS(() => viewport.offsetTop);
      field.style.lineHeight = '24px';
      viewport.offsetTop = 354;
      bounds(box, -201, 999);
      bounds(field, -200, 998);
      const rects = jest.spyOn(HTMLSpanElement.prototype, 'getClientRects');
      rects.mockReturnValue([
        { top: 48, height: 20 },
      ] as unknown as DOMRectList);
      fireEvent(document, new Event('selectionchange'));
      await settleViewport();
      expect(scroll).not.toHaveBeenCalled();
      rects.mockReturnValue([
        { top: 264, height: 20 },
      ] as unknown as DOMRectList);
      fireEvent(document, new Event('selectionchange'));
      await settleViewport();
      expect(scroll.mock.calls).toEqual([[0, 26]]);
    });
    it('포커스 직후 가려졌다가 웹뷰가 스스로 이동하면 보정하지 않는다', async () => {
      const { viewport, scroll } = await prepare();
      simulateIOS(() => viewport.offsetTop);
      const third = screen.getByLabelText('이런 사람이 오면 좋아요');
      bounds(third.parentElement!, 490, 566);
      act(() => third.focus());
      await nextFrame();
      viewport.offsetTop = 217;
      bounds(third.parentElement!, 214, 290);
      await settleViewport();
      expect(scroll).not.toHaveBeenCalled();
    });
    it('안정화 도중 수동 이동하면 대기 중인 보정을 취소한다', async () => {
      const { scroll } = await prepare();
      const third = screen.getByLabelText('이런 사람이 오면 좋아요');
      bounds(third.parentElement!, 490, 566);
      act(() => third.focus());
      await nextFrame();
      fireEvent.touchMove(document.body);
      fireEvent.touchEnd(document.body);
      await settleViewport();
      expect(scroll).not.toHaveBeenCalled();
    });
    it('계속 움직여도 10프레임 안에 재측정하고 대기를 종료한다', async () => {
      const { scroll, viewport } = await prepare();
      const third = screen.getByLabelText('이런 사람이 오면 좋아요');
      bounds(third.parentElement!, 490, 566);
      act(() => third.focus());
      for (let i = 0; i < 10; i++) {
        viewport.offsetTop += 2;
        await nextFrame();
      }
      expect(scroll.mock.calls).toEqual([[0, 152]]);
    });
    async function prepare() {
      const viewport = Object.assign(new EventTarget(), {
        height: 506,
        width: 390,
        offsetTop: 104,
      });
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: viewport,
      });
      const save = setup(390);
      const field = screen.getByLabelText(
        '이런 활동을 해요',
      ) as HTMLTextAreaElement;
      const scroll = jest
        .spyOn(window, 'scrollBy')
        .mockImplementation(() => {});
      bounds(document.querySelector('header')!, 0, 48);
      bounds(save.parentElement!, 426, 506);
      const box = field.parentElement!;
      bounds(box, 215, 291);
      act(() => field.focus());
      await settleViewport();
      scroll.mockClear();
      return { viewport, scroll, field, box, bar: save.parentElement! };
    }
    it('첫 프레임에 표시 영역이 없어도 복구된 영역을 기준으로 한 번 보정한다', async () => {
      const { scroll, field, box, bar } = await prepare();
      bounds(box, 450, 526);
      bounds(bar, 104, 184);
      fireEvent.input(field);
      await nextFrame();
      bounds(bar, 426, 506);
      await settleViewport();
      expect(scroll.mock.calls).toEqual([[0, 112]]);
    });
    it('뷰포트와 고정 기준점의 이동이 상쇄돼도 각각 안정될 때까지 기다린다', async () => {
      const { viewport, scroll, field, box } = await prepare();
      let offset = viewport.offsetTop;
      simulateIOS(() => offset);
      bounds(box, 450, 526);
      fireEvent.input(field);
      await nextFrame();
      viewport.offsetTop += 0.3;
      offset += 0.6;
      await nextFrame();
      await nextFrame();
      bounds(box, 215, 291);
      await settleViewport();
      expect(scroll).not.toHaveBeenCalled();
    });
    it('동일 크기 resize가 반복돼도 편집 줄을 되돌리지 않는다', async () => {
      const { viewport, scroll, field, box } = await prepare();
      viewport.offsetTop = 354;
      field.style.lineHeight = '24px';
      bounds(box, -640, 260);
      bounds(field, -640, 260);
      const line = jest.spyOn(HTMLSpanElement.prototype, 'getClientRects');
      for (const top of [-636, -653, -564, -536, -535]) {
        line.mockReturnValue([
          { top: top + 642, height: 20 },
        ] as unknown as DOMRectList);
        viewport.dispatchEvent(new Event('resize'));
        await settleViewport();
      }
      expect(scroll.mock.calls).toEqual([]);
    });
    it.each(['input', 'selection', 'focus'])(
      '드래그와 관성 이동 중에는 대기하고 %s에서 보정을 재개한다',
      async (resume) => {
        const { viewport, scroll, field, box } = await prepare();
        bounds(box, 0, 76);
        fireEvent(window, new Event('resize'));
        fireEvent.touchStart(document.body);
        fireEvent.touchMove(document.body);
        viewport.height = 500;
        viewport.dispatchEvent(new Event('resize'));
        await settleViewport();
        fireEvent.touchEnd(document.body);
        fireEvent(document, new Event('selectionchange'));
        fireEvent(window, new Event('resize'));
        await settleViewport();
        expect(scroll).not.toHaveBeenCalled();
        if (resume === 'input') fireEvent.input(field);
        if (resume === 'selection') {
          field.setSelectionRange(0, 1);
          fireEvent(document, new Event('selectionchange'));
        }
        if (resume === 'focus') {
          const next = screen.getByLabelText('동아리를 소개할게요');
          bounds(next.parentElement!, 0, 76);
          act(() => next.focus());
        }
        await settleViewport();
        expect(scroll).toHaveBeenCalledWith(0, -116);
      },
    );
  });

  it('키보드가 표시 영역을 줄이면 보정하고 가용 공간이 없으면 멈춘다', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const viewport = Object.assign(new EventTarget(), {
      offsetTop: 20,
      height: 548,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: viewport,
    });
    try {
      const save = setup(320);
      const field = screen.getByLabelText('동아리를 소개할게요');
      const scroll = jest
        .spyOn(window, 'scrollBy')
        .mockImplementation(() => {});
      bounds(document.querySelector('header')!, 0, 48);
      bounds(save.parentElement!, 488, 568);
      bounds(field.parentElement!, 300, 376);
      act(() => field.focus());
      await settleViewport();
      expect(scroll).not.toHaveBeenCalled();
      viewport.height = 300;
      viewport.dispatchEvent(new Event('resize'));
      await settleViewport();
      expect(scroll).toHaveBeenCalledWith(0, 68);
      viewport.height = 28;
      viewport.dispatchEvent(new Event('resize'));
      await settleViewport();
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('네 입력란만 함께 관찰하고 앞 칸 높이가 바뀌면 포커스 위치를 다시 확인한다', async () => {
    const original = window.ResizeObserver;
    const observers: { fields: Element[]; notify: () => void }[] = [];
    window.ResizeObserver = class implements ResizeObserver {
      fields: Element[] = [];
      constructor(callback: ResizeObserverCallback) {
        observers.push({
          fields: this.fields,
          notify: () => callback([], this),
        });
      }
      observe(field: Element) {
        this.fields.push(field);
      }
      unobserve() {}
      disconnect() {}
    };
    try {
      const save = setup(320);
      const fields = [
        '동아리를 소개할게요',
        '이런 활동을 해요',
        '이런 사람이 오면 좋아요',
        '부원이 되면 이런 혜택이 있어요',
      ].map((label) => screen.getByLabelText(label));
      const observer = observers.find((o) => o.fields.length > 1);
      expect(observer?.fields).toEqual(fields);
      const scroll = jest
        .spyOn(window, 'scrollBy')
        .mockImplementation(() => {});
      bounds(save.parentElement!, 488, 568);
      const box = fields[3].parentElement!;
      bounds(box, 400, 476);
      act(() => fields[3].focus());
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
      bounds(box, 424, 500);
      observer!.notify();
      await nextFrame();
      expect(scroll).toHaveBeenCalledWith(0, 24);
    } finally {
      window.ResizeObserver = original;
    }
  });

  it('긴 글을 역방향으로 선택하면 선택 시작점의 줄을 기준으로 올린다', async () => {
    const save = setup(320);
    const field =
      screen.getByLabelText<HTMLTextAreaElement>('이런 활동을 해요');
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    bounds(document.querySelector('header')!, 0, 48);
    bounds(save.parentElement!, 488, 568);
    bounds(field.parentElement!, -300, 900);
    bounds(field, -300, 900);
    field.style.lineHeight = '24px';
    jest
      .spyOn(HTMLSpanElement.prototype, 'getClientRects')
      .mockImplementation(function (this: HTMLSpanElement) {
        return [
          { top: this.textContent === '동' ? 322 : 600, height: 20 },
        ] as unknown as DOMRectList;
      });
    act(() => {
      field.focus();
      field.setSelectionRange(1, 2, 'backward');
    });
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, -40);
  });

  it.each([
    [532, 608, 132],
    [20, 96, -40],
    [411, 487, 0],
    [30, 468, -20],
    [30.8, 466.8, -21],
  ])(
    '입력란이 %f~%fpx에 있으면 %ipx만 보정한다',
    async (top, bottom, delta) => {
      const save = setup(320);
      const field = screen.getByLabelText('이런 사람이 오면 좋아요');
      const scroll = jest
        .spyOn(window, 'scrollBy')
        .mockImplementation(() => {});
      bounds(document.querySelector('header')!, 0, 48);
      bounds(save.parentElement!, 488, 568);
      bounds(field.parentElement!, top, bottom);
      act(() => field.focus());
      await nextFrame();
      if (delta) expect(scroll).toHaveBeenCalledWith(0, delta);
      else expect(scroll).not.toHaveBeenCalled();
    },
  );

  it('입력란과 지우기 버튼을 함께 감싼 외곽이 가려지면 보정한다', async () => {
    const save = setup(320);
    const field = screen.getByLabelText('이런 활동을 해요');
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    bounds(save.parentElement!, 488, 568);
    bounds(field, 412, 488);
    act(() => field.focus());
    const clear = screen.getByRole('button', {
      name: '이런 활동을 해요 지우기',
    });
    expect(field.parentElement).toBe(clear.parentElement);
    bounds(clear.parentElement!, 411, 489);
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 13);
  });

  it('화면이 닫히면 문서의 선택 변경 감지를 해제한다', () => {
    const add = jest.spyOn(document, 'addEventListener');
    const remove = jest.spyOn(document, 'removeEventListener');
    setup(320);
    const listener = add.mock.calls.find(
      ([type, , capture]) => type === 'selectionchange' && capture === true,
    );
    expect(listener).toBeDefined();
    cleanup();
    expect(remove).toHaveBeenCalledWith(...listener!);
  });

  it.each(['입력란', '문서', '입력란과 문서'])(
    '%s에서 선택 변경을 감지하면 긴 글의 편집 줄이 가려질 때만 한 번 보정한다',
    async (source) => {
      const save = setup(320);
      const field = screen.getByLabelText('이런 활동을 해요');
      const scroll = jest
        .spyOn(window, 'scrollBy')
        .mockImplementation(() => {});
      jest
        .spyOn(save.parentElement!, 'getBoundingClientRect')
        .mockReturnValue({ top: 488 } as DOMRect);
      jest
        .spyOn(field.parentElement!, 'getBoundingClientRect')
        .mockReturnValue({ top: -300, height: 1200, bottom: 900 } as DOMRect);
      field.style.lineHeight = '24px';
      const line = (top: number) =>
        [{ top, height: 20 }] as unknown as DOMRectList;
      const rects = jest
        .spyOn(HTMLSpanElement.prototype, 'getClientRects')
        .mockReturnValue(line(100));
      act(() => field.focus());
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
      rects.mockReturnValue(line(482));
      if (source !== '문서') fireEvent(field, new Event('selectionchange'));
      if (source !== '입력란')
        fireEvent(document, new Event('selectionchange'));
      await nextFrame();
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith(0, 28);
    },
  );
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const box = (name: string | RegExp) => screen.getByRole('textbox', { name });

it.each([700, 701])(
  '%ipx FAQ 번호, 설명과 삭제 후 포커스를 함께 갱신한다',
  async (width) => {
    const user = userEvent.setup();
    const save = setup(width);
    const add = () => button(/FAQ 추가/);
    expect(box('FAQ 1번 질문')).toHaveAccessibleDescription(
      '2자 입력, 최대 100자',
    );
    expect(box('FAQ 1번 답변')).toHaveAccessibleDescription(
      '2자 입력, 최대 300자',
    );
    await user.click(add());
    expect(box('FAQ 2번 질문')).toHaveFocus();
    await user.click(add());
    const third = box('FAQ 3번 질문');
    await user.keyboard('abc');
    expect(third).toHaveAccessibleDescription('3자 입력, 최대 100자');
    expect(box('FAQ 3번 답변')).toHaveAccessibleDescription(
      '0자 입력, 최대 300자',
    );
    const ids = Array.from(document.querySelectorAll('[id]'), (el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    await user.click(button('FAQ 2번 삭제'));
    expect(box('FAQ 2번 질문')).toBe(third);
    expect(third).toHaveFocus();
    await user.click(save);
    expect(mockUpdate.mock.calls[0][0].changes.description.faqs).toEqual([
      { question: '질문', answer: '답변' },
      { question: 'abc', answer: '' },
    ]);
    await user.click(button('FAQ 2번 삭제'));
    expect(box('FAQ 1번 질문')).toHaveFocus();
    await user.click(button('FAQ 1번 삭제'));
    expect(add()).toHaveFocus();
  },
);

it.each(['{Enter}', ' '])(
  '모바일 답변과 수상 내역에서 Tab 이동 및 %s 지우기 후 입력으로 복귀한다',
  async (key) => {
    const user = userEvent.setup();
    setup(375);
    async function clear(field: HTMLElement, name: RegExp) {
      await user.click(field);
      await user.tab();
      expect(button(name)).toHaveFocus();
      await user.tab({ shift: true });
      expect(field).toHaveFocus();
      await user.tab();
      await user.keyboard(key);
      expect(field).toHaveFocus();
      expect(field).toHaveValue('');
    }
    await clear(box('FAQ 1번 답변'), /FAQ 1번 답변 지우기/);
    await user.click(button(/수상 내역 편집/));
    await user.click(screen.getByText('학기 추가'));
    await user.click(button('추가하기'));
    const first = box(/년 [12]학기 수상 내역 1번/);
    expect(first).toHaveFocus();
    await user.keyboard('abc');
    await clear(first, /수상 내역 1번 내용 지우기/);
    await user.click(button(/년 [12]학기 수상내역 추가/));
    expect(box(/수상 내역 2번/)).toHaveFocus();
    await user.click(button(/년 [12]학기 삭제/));
    expect(screen.getByText('학기 추가').closest('button')).toHaveFocus();
    expect(mockUpdate).not.toHaveBeenCalled();
  },
);

it('PC에서 수상 행과 학기 삭제 후 표시 순서의 이웃으로 이동한다', async () => {
  const user = userEvent.setup();
  setup(701);
  const add = button('학기 추가');
  await user.click(add);
  const first = box(/1학기 수상 내역 1번/);
  expect(first).toHaveFocus();
  await user.click(button(/1학기 수상 내역 추가/));
  const second = box(/1학기 수상 내역 2번/);
  expect(second).toHaveFocus();
  await user.keyboard('abc');
  await user.click(button(/1학기 수상 내역 1번 삭제/));
  expect(box(/1학기 수상 내역 1번/)).toBe(second);
  expect(second).toHaveFocus();
  await user.click(button(/1학기 삭제/));
  expect(add).toHaveFocus();
});

it('모바일 학기 선택을 키보드로 변경하고 취소하면 여는 버튼으로 돌아간다', async () => {
  const user = userEvent.setup();
  setup(375);
  await user.click(screen.getByText('없음'));
  const open = screen.getByText('학기 추가').closest('button')!;
  await user.click(open);
  const list = screen.getByRole('listbox', { name: '학기를 선택해주세요' });
  expect(list).toHaveFocus();
  const before = list.getAttribute('aria-activedescendant');
  await user.keyboard('{ArrowUp}');
  expect(list.getAttribute('aria-activedescendant')).not.toBe(before);
  await user.keyboard('{Escape}');
  expect(open).toHaveFocus();
});

it('PC 학기를 키보드로 선택하고 최신 학기를 삭제하면 이전 학기에 포커스한다', async () => {
  const user = userEvent.setup();
  setup(701);
  const add = button('학기 추가');
  await user.click(add);
  const first = box(/1학기 수상 내역 1번/);
  const term = screen.getByRole('combobox', { name: '학기' });
  act(() => term.focus());
  await user.keyboard('{Enter}{ArrowDown}{Enter}');
  await user.click(add);
  expect(box(/2학기 수상 내역 1번/)).toHaveFocus();
  await user.click(button(/2학기 삭제/));
  expect(first).toHaveFocus();
});

it('낮은 화면에서 수상 지우기 버튼에 포커스해도 학기 추가 버튼을 피한다', async () => {
  setup(320);
  fireEvent.click(screen.getByText('없음'));
  fireEvent.click(screen.getByText('학기 추가'));
  fireEvent.click(button('추가하기'));
  const field = box(/수상 내역 1번/);
  fireEvent.change(field, { target: { value: '상' } });
  const row = field.closest<HTMLElement>('[data-intro-scroll]')!;
  const clear = button(/내용 지우기/);
  const rect = (
    el: Element,
    top: number,
    bottom: number,
    left = 0,
    right = 300,
  ) =>
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      top,
      bottom,
      left,
      right,
      height: bottom - top,
    } as DOMRect);
  rect(document.querySelector('header')!, 0, 48);
  rect(button('저장하기').parentElement!, 139, 219);
  rect(button('학기 추가'), 70, 118, 252);
  rect(row, 70, 122);
  rect(field, 85, 108);
  rect(clear, 85, 107, 216, 238);
  act(() => clear.focus());
  await act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  expect(row.style.getPropertyValue(AWARD_BUTTON_OVERLAP)).toBe('48px');
});

it('모바일 학기 표시 순서와 저장 순서를 구분하고 삭제 후 인접 학기로 이동한다', async () => {
  const user = userEvent.setup();
  setup(390);
  await user.click(button(/수상 내역 편집/));
  const addSemester = async (key: string) => {
    await user.click(
      screen.getAllByRole('button', { name: '학기 추가' }).at(-1)!,
    );
    await user.keyboard(key);
    const selected = screen.getByRole('option', { selected: true });
    const [year, term] = selected.textContent!.split(' ');
    await user.keyboard('{Tab}{Enter}');
    const label = year + '년 ' + term;
    expect(box(label + ' 수상 내역 1번')).toHaveFocus();
    await user.keyboard('abc');
    return label;
  };
  const oldest = await addSemester('{Home}');
  const newest = await addSemester('{End}');
  const oldField = box(oldest + ' 수상 내역 1번');
  const middle = await addSemester('{Home}');
  expect(screen.getAllByRole('textbox', { name: /수상 내역 1번/ })).toEqual([
    oldField,
    box(middle + ' 수상 내역 1번'),
    box(newest + ' 수상 내역 1번'),
  ]);
  await user.click(button(middle + ' 삭제'));
  expect(box(newest + ' 수상 내역 1번')).toHaveFocus();
  await user.click(button(newest + ' 삭제'));
  expect(oldField).toHaveFocus();
  await addSemester('{End}');
  await user.click(button('저장하기'));
  const awards = mockUpdate.mock.calls[0][0].changes.description.awards;
  expect(awards).toEqual([
    {
      year: Number(oldest.slice(0, 4)),
      semesterTerm: 'FIRST',
      achievements: ['abc'],
    },
    {
      year: Number(newest.slice(0, 4)),
      semesterTerm: 'SECOND',
      achievements: ['abc'],
    },
  ]);
});

const missingTerm = {
  year: new Date().getFullYear(),
  semesterTerm: null,
  achievements: ['기존'],
};

it('모바일 요약은 최신순으로 표시하고 누락된 학기에 대체 이름을 제공한다', () => {
  setup(390, [
    { year: 2020, semesterTerm: 'FIRST', achievements: ['이전'] },
    missingTerm,
  ]);
  expect(
    screen.getAllByRole('button', { name: /수상 내역 편집/ })[0],
  ).toHaveAccessibleName('학기 미지정 수상 내역 편집, 1건');
});

it.each([390, 1280])(
  '%ipx에서 누락되거나 비정상인 학기는 미지정으로 표시하고 수상 내용을 유지한다',
  async (width) => {
    const user = userEvent.setup();
    setup(width, [
      missingTerm,
      { year: 2023, semesterTerm: 'UNKNOWN', achievements: ['특별상'] },
      { year: 2024, semesterTerm: 'SECOND', achievements: ['우수상'] },
    ]);
    if (width === 390) {
      const rows = screen.getAllByRole('button', {
        name: /학기 미지정 수상 내역 편집/,
      });
      expect(rows).toHaveLength(2);
      rows.forEach((row) => expect(row).toHaveTextContent('학기 미지정'));
      await user.click(rows[0]);
    }
    expect(screen.getAllByText('학기 미지정')).toHaveLength(2);
    expect(screen.getByText('2024 2학기')).toBeVisible();
    expect(screen.queryByText('2023 2학기')).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('textbox', { name: '학기 미지정 수상 내역 1번' }),
    ).toHaveLength(2);
    expect(screen.getByDisplayValue('기존')).toBeEnabled();
    expect(screen.getByDisplayValue('특별상')).toBeEnabled();
  },
);

it('PC에서 정렬값이 같아도 새 학기에 포커스하고 저장 순서를 유지한다', async () => {
  const user = userEvent.setup();
  const previous = {
    year: 2020,
    semesterTerm: 'FIRST',
    achievements: ['이전'],
  };
  const save = setup(701, [previous, missingTerm]);
  await user.click(screen.getByRole('combobox', { name: '학기' }));
  await user.keyboard('{End}{Enter}');
  await user.click(button('학기 추가'));
  const added = box(/2학기 수상 내역 1번/);
  expect(added).toHaveFocus();
  expect(screen.getAllByRole('textbox', { name: /수상 내역 1번/ })).toEqual([
    screen.getByDisplayValue('기존'),
    added,
    screen.getByDisplayValue('이전'),
  ]);
  await user.keyboard('상');
  await user.click(save);
  expect(mockUpdate.mock.calls[0][0].changes.description.awards).toEqual([
    previous,
    missingTerm,
    { ...missingTerm, semesterTerm: 'SECOND', achievements: ['상'] },
  ]);
});

it.each([390, 701])(
  '%ipx 중복 학기 중 앞 학기를 삭제해도 뒤 입력란과 편집값을 보존한다',
  async (width) => {
    const user = userEvent.setup();
    const first = { year: 2024, semesterTerm: 'FIRST', achievements: ['첫째'] };
    setup(width, [first, { ...first, achievements: ['둘째'] }]);
    if (width === 390)
      await user.click(
        screen.getAllByRole('button', { name: /수상 내역 편집/ })[0],
      );
    const second = screen.getByDisplayValue('둘째');
    await user.type(second, '상');
    await user.click(screen.getAllByRole('button', { name: /1학기 삭제/ })[0]);
    expect(screen.getByDisplayValue('둘째상')).toBe(second);
    expect(second).toHaveFocus();
  },
);

it('PC 연도 탐색은 활성 옵션을 화면에 표시하고 Escape는 취소, Enter는 확정한다', async () => {
  const user = userEvent.setup();
  setup(701);
  const trigger = screen.getByRole('combobox', { name: '연도' });
  const before = trigger.textContent;
  await user.click(trigger);
  const last = screen.getAllByRole('option').at(-1)!;
  last.scrollIntoView = jest.fn();
  await user.keyboard('{End}');
  expect(last.scrollIntoView).toHaveBeenCalledWith(
    expect.objectContaining({ block: 'nearest' }),
  );
  expect(trigger).toHaveAttribute('aria-activedescendant', last.id);
  expect(last).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Escape}');
  expect(trigger).toHaveTextContent(before!);
  expect(trigger).toHaveFocus();
  await user.keyboard('{Enter}{End}{Enter}');
  expect(trigger).toHaveTextContent(last.textContent!);
});

it.each([390, 700, 701])(
  '너비 %i에서 모바일 소개 본문 네 칸에만 별도 측정을 적용한다',
  (width) => {
    const measured = new Set<string>();
    jest
      .spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLTextAreaElement) {
        if (this.getAttribute('aria-hidden') === 'true')
          measured.add(this.value);
        return 74;
      });
    setup(width);
    expect([...measured].filter(Boolean).sort()).toEqual(
      width <= 700 ? ['소개', '활동', '지원자', '대여'].sort() : [],
    );
  },
);

it.each([375, 1024])(
  '%ipx에서 같은 항목 충돌은 내 초안과 최신 값을 비교하고 선택 후 직접 저장한다',
  async (width) => {
    const root = document.createElement('div');
    root.id = 'modal-root';
    document.body.appendChild(root);
    try {
      const user = userEvent.setup();
      const save = setup(width);
      const intro = screen.getByLabelText('동아리를 소개할게요');
      fireEvent.change(intro, { target: { value: '내 소개' } });
      await user.click(save);
      act(() =>
        mockUpdate.mock.calls[0][1].onSuccess({
          kind: 'conflict',
          club: {
            id: adminClubId,
            version: 13,
            description: { ...description, introDescription: '다른 소개' },
          },
        }),
      );
      expect(screen.getByRole('dialog')).toHaveTextContent('다른 소개');
      expect(screen.getByRole('dialog')).toHaveTextContent('내 소개');
      await user.click(screen.getByRole('button', { name: '내 초안 유지' }));
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(intro).toHaveValue('내 소개');
      await user.click(save);
      expect(mockUpdate.mock.calls[1][0]).toEqual({
        expectedClubId: adminClubId,
        version: 13,
        changes: { description: { introDescription: '내 소개' } },
      });
    } finally {
      root.remove();
    }
  },
);

it.each([null, 'UNKNOWN'])(
  '수상 충돌에서 학기 값이 %s이면 미지정으로 표시하고 최신 내역을 선택한다',
  async (semesterTerm) => {
    const root = document.createElement('div');
    root.id = 'modal-root';
    document.body.appendChild(root);
    try {
      const user = userEvent.setup();
      const award = {
        year: 2025,
        semesterTerm: 'FIRST',
        achievements: ['입상'],
      };
      setup(390, [award]);
      await user.click(button(/수상 내역 편집/));
      await user.type(screen.getByDisplayValue('입상'), ' 수정');
      await user.click(button('저장하기'));
      act(() =>
        mockUpdate.mock.calls[0][1].onSuccess({
          kind: 'conflict',
          club: {
            id: adminClubId,
            version: 13,
            description: {
              ...description,
              awards: [{ ...award, semesterTerm, achievements: ['최신 수상'] }],
            },
          },
        }),
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('학기 미지정 최신 수상');
      expect(dialog).toHaveTextContent('2025년 1학기 입상 수정');
      await user.click(button('최신 내용 사용'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(button(/학기 미지정 수상 내역 편집/)).toBeInTheDocument();
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    } finally {
      root.remove();
    }
  },
);
