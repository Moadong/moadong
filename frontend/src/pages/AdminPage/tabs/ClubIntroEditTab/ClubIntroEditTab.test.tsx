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
const mockTrack = jest.fn();
jest.mock('@/hooks/Queries/useClub', () => ({
  useUpdateClubDetail: () => ({ mutate: mockUpdate }),
}));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => mockTrack);
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());
jest.mock('@/utils/webviewBridge', () => ({ requestNavigateBack: jest.fn() }));

const widthBefore = window.innerWidth;
afterEach(() => {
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
function setup(width: number) {
  window.innerWidth = width;
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={{ id: 'club', description }} />}>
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
    expect(intro).toHaveAttribute('maxlength', '200');
    for (const field of [activity, candidate, benefits])
      expect(field).toHaveAttribute('maxlength', '500');
    expect(intro).toHaveAccessibleDescription('2 / 200');
    await user.type(activity, '{Enter}출사');
    expect(activity).toHaveAccessibleDescription('5 / 500');
    expect(mockUpdate).not.toHaveBeenCalled();
    fireEvent.change(candidate, { target: { value: '사진 초보' } });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(mockTrack).toHaveBeenCalledWith(
      ADMIN_EVENT.CLUB_UPDATE_BUTTON_CLICKED,
      { section: 'intro' },
    );
    expect(mockUpdate.mock.calls[0][0].description).toEqual({
      ...description,
      activityDescription: '활동\n출사',
      idealCandidate: { tags: ['사진'], content: '사진 초보' },
    });
    act(() => mockUpdate.mock.calls[0][1].onError(new Error('실패')));
    expect(candidate).toHaveValue('사진 초보');
    await user.click(save);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    act(() => mockUpdate.mock.calls[1][1].onSuccess());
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
  expect(input).toHaveAccessibleDescription('0 / 500');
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
  expect(mockUpdate.mock.calls[0][0].description.idealCandidate).toEqual({
    tags: ['사진'],
    content: '누구나',
  });
});

describe('소개 입력란의 상하단 가림', () => {
  const bounds = (el: Element, start: number, end: number) =>
    jest.spyOn(el, 'getBoundingClientRect').mockReturnValue({
      left: 20,
      right: 300,
      top: start,
      bottom: end,
      height: end - start,
    } as DOMRect);

  const nextFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  it('화면에 보이는 FAQ 답변은 라벨이 연결되어도 이동하지 않는다', async () => {
    const save = setup(320);
    const answer = screen.getByDisplayValue('답변');
    const label = document.createElement('label');
    label.htmlFor = answer.id = 'faq-answer';
    answer.parentElement!.append(label);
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
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
      viewport.height = 300;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(scroll).toHaveBeenCalledWith(0, 68);
      viewport.height = 28;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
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
