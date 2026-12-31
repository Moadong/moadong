import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { changePassword } from '@/apis/auth';
import { sessionRevision } from '@/apis/auth/adminSession';
import { ADMIN_EVENT } from '@/constants/eventName';
import { theme } from '@/styles/theme';
import AccountEditTab from './AccountEditTab';

const mockTrack = jest.fn();
jest.mock('@/apis/auth', () => ({ changePassword: jest.fn() }));
jest.mock('@/hooks/Mixpanel/useMixpanelTrack', () => () => mockTrack);
jest.mock('@/hooks/Mixpanel/useTrackPageView', () => jest.fn());
jest.mock('@/utils/webviewBridge', () => ({ requestNavigateBack: jest.fn() }));

const originalWidth = window.innerWidth;
const valid = 'Sample99!';
afterEach(() => {
  window.innerWidth = originalWidth;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

function setup(width: number) {
  window.innerWidth = width;
  render(
    <MemoryRouter>
      <ThemeProvider theme={theme}>
        <AccountEditTab />
      </ThemeProvider>
    </MemoryRouter>,
  );
  const password = screen.getByLabelText('새 비밀번호');
  const confirm = screen.getByLabelText('새 비밀번호 재입력');
  const submit = screen.getByRole('button', { name: '비밀번호 변경하기' });
  const fill = (first: string, second: string) => {
    fireEvent.change(password, { target: { value: first } });
    fireEvent.change(confirm, { target: { value: second } });
  };
  return { password, confirm, submit, fill };
}

describe.each([1280, 390])('비밀번호 수정 (%ipx)', (width) => {
  it('입력 조건과 오류를 각각 연결하고 비밀번호를 개별로 표시한다', () => {
    const { password, confirm, submit, fill } = setup(width);
    const guidance = '8~20자, 영문·숫자·기호(!@#$%^) 포함';
    expect(password).toHaveAccessibleDescription(guidance);
    expect(confirm).toHaveAccessibleDescription(
      '위와 같은 비밀번호를 입력해 주세요.',
    );
    expect(password).toHaveAttribute('maxlength', '20');
    expect(confirm).toHaveAttribute('maxlength', '20');
    fill('abcd', '12345');
    expect(password).toBeInvalid();
    expect(confirm).toBeInvalid();
    expect(password).toHaveAccessibleDescription(
      '8~20자, 영문·숫자와 기호(!@#$%^) 필수',
    );
    expect(confirm).toHaveAccessibleDescription(
      '비밀번호가 일치하지 않습니다.',
    );
    fireEvent.click(screen.getByRole('button', { name: '새 비밀번호 보기' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(confirm).toHaveAttribute('type', 'password');
    expect(
      screen.getByRole('button', { name: '새 비밀번호 재입력 보기' }),
    ).toBeEnabled();
    fill(valid, valid);
    expect(password).toBeValid();
    expect(password).toHaveAccessibleDescription(guidance);
    expect(confirm).toBeValid();
    expect(submit).toBeEnabled();
  });

  it('재입력란에서 Enter로 한 번 제출한다', async () => {
    const user = userEvent.setup();
    const { confirm, fill } = setup(width);
    fill(valid, valid);
    await user.click(confirm);
    await user.keyboard('{Enter}');
    expect(changePassword).toHaveBeenCalledTimes(1);
    expect(changePassword).toHaveBeenCalledWith(
      { password: valid },
      sessionRevision(),
    );
  });

  it('저장 중 중복 요청을 막고 성공하면 입력을 비우고 길이만 기록한다', async () => {
    jest.mocked(changePassword).mockResolvedValueOnce(undefined);
    const { password, confirm, submit, fill } = setup(width);
    fill(valid, valid);
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    expect(password).toBeDisabled();
    expect(confirm).toBeDisabled();
    fireEvent.click(submit);
    await waitFor(() => expect(password).toHaveValue(''));
    expect(confirm).toHaveValue('');
    expect(changePassword).toHaveBeenCalledTimes(1);
    expect(changePassword).toHaveBeenCalledWith(
      { password: valid },
      sessionRevision(),
    );
    expect(mockTrack).toHaveBeenCalledWith(
      ADMIN_EVENT.PASSWORD_CHANGE_BUTTON_CLICKED,
      {
        new_password_length: valid.length,
        confirm_password_length: valid.length,
      },
    );
  });
});

it('모바일에서는 조건을 충족하고 두 값이 일치해야 저장할 수 있다', () => {
  const { submit, fill } = setup(390);
  expect(submit).toBeDisabled();
  fill('abcdefgh', 'abcdefgh');
  expect(submit).toBeDisabled();
  fill(valid, valid + '!');
  expect(submit).toBeDisabled();
  fill(valid, valid);
  expect(submit).toBeEnabled();
});

it('PC에서 형식이 잘못된 비밀번호를 제출하면 입력란과 같은 조건을 알리고 요청을 보내지 않는다', () => {
  const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
  const { password, submit, fill } = setup(1280);
  const requirements = '8~20자, 영문·숫자와 기호(!@#$%^) 필수';
  fill('Sample99', 'Sample99');
  expect(password).toHaveAccessibleDescription(requirements);
  expect(submit).toBeEnabled();

  fireEvent.click(submit);

  expect(alert).toHaveBeenCalledWith(
    `비밀번호가 조건에 맞지 않습니다.\n${requirements}`,
  );
  expect(changePassword).not.toHaveBeenCalled();
});

it('PC에서 빈 값으로 제출하면 안내하고 저장 실패 시 재입력 없이 다시 시도할 수 있다', async () => {
  const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
  const { password, confirm, submit, fill } = setup(1280);
  fireEvent.click(submit);
  expect(alert).toHaveBeenCalledWith(
    '새 비밀번호와 확인 필드를 모두 입력해주세요.',
  );
  expect(changePassword).not.toHaveBeenCalled();
  jest.mocked(changePassword).mockRejectedValueOnce(new Error('저장 실패'));
  fill(valid, valid);
  fireEvent.click(submit);
  await waitFor(() => expect(alert).toHaveBeenCalledWith('저장 실패'));
  expect(password).toHaveValue(valid);
  expect(confirm).toHaveValue(valid);
  expect(password).toBeEnabled();
  expect(confirm).toBeEnabled();
  expect(submit).toBeEnabled();

  jest.mocked(changePassword).mockResolvedValueOnce(undefined);
  fireEvent.click(submit);
  expect(changePassword).toHaveBeenCalledTimes(2);
  expect(changePassword).toHaveBeenNthCalledWith(
    2,
    { password: valid },
    sessionRevision(),
  );
  await waitFor(() => expect(password).toHaveValue(''));
  expect(confirm).toHaveValue('');
});

it('안내 문구에서 기존 운영진 문의 채널을 새 탭으로 연다', () => {
  setup(390);
  const link = screen.getByRole('link', {
    name: '모아동 관리자 카카오 오픈채팅 열기',
  });
  expect(link).toHaveAttribute('href', 'https://open.kakao.com/o/s21dRWjh');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

it('모바일에서 두 값이 다르면 Enter로도 제출하지 않는다', async () => {
  const user = userEvent.setup();
  const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
  const { confirm, fill } = setup(390);
  fill(valid, valid + '!');
  await user.click(confirm);
  await user.keyboard('{Enter}');
  expect(changePassword).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
});

describe('고정 버튼에 가려진 입력란과 안내', () => {
  function setupScroll(width = 320) {
    const { confirm, submit } = setup(width);
    const scroll = jest.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const helper = screen.getByText('위와 같은 비밀번호를 입력해 주세요.');
    const bounds = (element: HTMLElement, top: number, bottom: number) =>
      jest.spyOn(element, 'getBoundingClientRect').mockReturnValue({
        top,
        bottom,
        height: bottom - top,
      } as DOMRect);
    const footer = bounds(submit.parentElement!, 488, 568);
    const field = bounds(confirm, 380, 428);
    const description = bounds(helper, 437, 504);
    return { confirm, scroll, field, description, footer };
  }

  const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(resolve));

  it('포커스된 안내가 가려지면 가려진 거리와 여유 12px만 이동한다', async () => {
    const { confirm, scroll } = setupScroll();
    confirm.focus();
    await nextFrame();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith(0, 28);
  });

  it('다른 설명이 앞에 있어도 해당 입력란의 안내까지 보이게 한다', async () => {
    const { confirm, scroll } = setupScroll();
    const other = screen.getByLabelText('새 비밀번호');
    const ids = [other, confirm].map((input) =>
      input.getAttribute('aria-describedby'),
    );
    confirm.setAttribute('aria-describedby', ids.join(' '));
    confirm.focus();
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 28);
  });

  it('본인 안내가 연결되지 않으면 다른 칸의 안내를 따라 이동하지 않는다', async () => {
    const { confirm, scroll } = setupScroll();
    const otherHelper = screen.getByText('8~20자, 영문·숫자·기호(!@#$%^) 포함');
    confirm.setAttribute('aria-describedby', otherHelper.id);
    jest
      .spyOn(otherHelper, 'getBoundingClientRect')
      .mockReturnValue({ bottom: 550 } as DOMRect);
    confirm.focus();
    await nextFrame();
    expect(scroll).not.toHaveBeenCalled();
  });

  it.each([
    [32, 504, -16],
    [56, 504, 8],
    [48, 504, 0],
    [40.2, 480, -8],
    [58.7, 498.5, 10],
    [48.9, 488.5, 0],
    [380, 488.1, 13],
  ])(
    '입력란 상단을 보호하면서 안내 가림을 보정한다 (상단 %f, 안내 끝 %f, 이동 %i)',
    async (top, bottom, distance) => {
      const { confirm, scroll, field, description } = setupScroll();
      jest
        .spyOn(screen.getByRole('banner'), 'getBoundingClientRect')
        .mockReturnValue({ bottom: 48 } as DOMRect);
      field.mockReturnValue({ top, bottom: top + 48 } as DOMRect);
      description.mockReturnValue({ bottom } as DOMRect);
      confirm.focus();
      await nextFrame();
      if (distance === 0) expect(scroll).not.toHaveBeenCalled();
      else expect(scroll).toHaveBeenCalledWith(0, distance);
    },
  );

  it('보이는 화면이 줄어들면 하단 버튼보다 위에 있는 화면 경계로 보정한다', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const viewport = Object.assign(new EventTarget(), {
      offsetTop: 20,
      height: 540,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: viewport,
    });
    try {
      const { confirm, scroll, footer } = setupScroll();
      footer.mockReturnValue({ top: 520 } as DOMRect);
      confirm.focus();
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
      viewport.height = 450;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(scroll).toHaveBeenCalledWith(0, 46);
    } finally {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('여유가 12px보다 작아도 보이면 그대로 두고 오류가 길어지면 다시 확인한다', async () => {
    const { confirm, scroll, description } = setupScroll();
    description.mockReturnValue({ bottom: 487 } as DOMRect);
    confirm.focus();
    await nextFrame();
    expect(scroll).not.toHaveBeenCalled();
    description.mockReturnValue({ bottom: 505 } as DOMRect);
    fireEvent.change(confirm, { target: { value: 'abc' } });
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 29);
  });

  it('화면 크기가 변해 버튼이 안내를 덮을 때만 이동한다', async () => {
    const { confirm, scroll, footer } = setupScroll();
    footer.mockReturnValue({ top: 520 } as DOMRect);
    confirm.focus();
    await nextFrame();
    expect(scroll).not.toHaveBeenCalled();
    footer.mockReturnValue({ top: 480 } as DOMRect);
    fireEvent.resize(window);
    await nextFrame();
    expect(scroll).toHaveBeenCalledWith(0, 36);
  });

  it('버튼이 고정되지 않는 PC 배치에서는 이동하지 않는다', async () => {
    const { confirm, scroll } = setupScroll(1280);
    confirm.focus();
    await nextFrame();
    expect(scroll).not.toHaveBeenCalled();
  });

  it.each([320, 1280])(
    '포커스를 잃은 입력란은 이동시키지 않는다 (%ipx)',
    async (width) => {
      const { confirm, scroll } = setupScroll(width);
      confirm.focus();
      confirm.blur();
      await nextFrame();
      expect(scroll).not.toHaveBeenCalled();
    },
  );
});
