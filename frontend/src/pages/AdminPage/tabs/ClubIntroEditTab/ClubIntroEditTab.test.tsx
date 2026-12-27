import '@testing-library/jest-dom';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { ADMIN_EVENT } from '@/constants/eventName';
import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import { theme } from '@/styles/theme';
import ClubIntroEditTab from './ClubIntroEditTab';

jest.mock(
  '@/assets/images/icons/input_clear_button_icon.svg',
  () => 'clear.svg',
);
jest.mock('@/assets/images/icons/add_icon.svg', () => 'add_icon.svg');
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
