import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import {
  useDeleteProfileImage,
  useStudentProfile,
  useUpdateStudentProfile,
  useUploadProfileImage,
} from '@/hooks/Queries/useStudentProfile';
import useDevice from '@/hooks/useDevice';
import { MAX_FILE_SIZE } from '@/constants/uploadLimit';
import { theme } from '@/styles/theme';
import ProfileSetupPage from './ProfileSetupPage';

jest.mock('@/hooks/Queries/useStudentProfile', () => ({
  useStudentProfile: jest.fn(),
  useUpdateStudentProfile: jest.fn(),
  useUploadProfileImage: jest.fn(),
  useDeleteProfileImage: jest.fn(),
}));

jest.mock('@/hooks/useDevice', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('@/utils/generateOnboardingNickname', () => ({
  __esModule: true,
  default: jest.fn(() => '테스트닉네임'),
}));

jest.mock('@/components/common/Header/Header', () => ({
  __esModule: true,
  default: () => <div data-testid='header' />,
}));

jest.mock('@/components/common/WebviewTopBar/WebviewTopBar', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));

jest.mock('@/components/common/Toast/Toast', () => ({
  __esModule: true,
  default: ({
    isOpen,
    message,
  }: {
    isOpen: boolean;
    message: string;
    onClose: () => void;
  }) => (isOpen ? <div role='alert'>{message}</div> : null),
}));

jest.mock('@/components/common/OutlinePillButton/OutlinePillButton', () => ({
  __esModule: true,
  default: ({
    children,
    disabled,
    onClick,
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick?: () => void;
  }) => (
    <button disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
}));

const mockedUseStudentProfile = useStudentProfile as jest.Mock;
const mockedUseUpdateStudentProfile = useUpdateStudentProfile as jest.Mock;
const mockedUseUploadProfileImage = useUploadProfileImage as jest.Mock;
const mockedUseDeleteProfileImage = useDeleteProfileImage as jest.Mock;
const mockedUseDevice = useDevice as jest.Mock;

const renderPage = () =>
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <ProfileSetupPage />
      </MemoryRouter>
    </ThemeProvider>,
  );

const setupNormalProfile = () => {
  mockedUseStudentProfile.mockReturnValue({
    data: { nickname: '테스트', profileImageUrl: null },
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
};

describe('ProfileSetupPage — 이미지 버튼 상태', () => {
  beforeEach(() => {
    mockedUseDevice.mockReturnValue({
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isLaptop: false,
    });
    mockedUseUpdateStudentProfile.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    mockedUseUploadProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    mockedUseDeleteProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    setupNormalProfile();
  });

  it('이미지가 없을 때 초기화 버튼이 비활성화된다', () => {
    renderPage();
    expect(screen.getByRole('button', { name: '초기화' })).toBeDisabled();
  });

  it('이미지가 있을 때 초기화 버튼이 활성화된다', () => {
    mockedUseStudentProfile.mockReturnValue({
      data: {
        nickname: '테스트',
        profileImageUrl: 'https://cdn.moadong.com/test.jpg',
      },
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    });
    renderPage();
    expect(screen.getByRole('button', { name: '초기화' })).toBeEnabled();
  });

  it('업로드 중에는 이미지 수정·초기화 버튼이 비활성화된다', () => {
    mockedUseUploadProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: true,
    });
    renderPage();
    expect(screen.getByRole('button', { name: '이미지 수정' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '초기화' })).toBeDisabled();
  });

  it('삭제 중에는 이미지 수정·초기화 버튼이 비활성화된다', () => {
    mockedUseStudentProfile.mockReturnValue({
      data: {
        nickname: '테스트',
        profileImageUrl: 'https://cdn.moadong.com/test.jpg',
      },
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    });
    mockedUseDeleteProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: true,
    });
    renderPage();
    expect(screen.getByRole('button', { name: '이미지 수정' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '초기화' })).toBeDisabled();
  });

  it('허용하지 않는 파일 형식을 선택하면 에러 토스트가 뜨고 uploadImage가 호출되지 않는다', async () => {
    const mockUpload = jest.fn();
    mockedUseUploadProfileImage.mockReturnValue({
      mutateAsync: mockUpload,
      isPending: false,
    });
    renderPage();
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const pdfFile = new File(['data'], 'doc.pdf', { type: 'application/pdf' });
    await userEvent.upload(fileInput, pdfFile, { applyAccept: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '지원하지 않는 파일 형식이에요.',
    );
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('MAX_FILE_SIZE를 초과하는 파일을 선택하면 에러 토스트가 뜨고 uploadImage가 호출되지 않는다', async () => {
    const mockUpload = jest.fn();
    mockedUseUploadProfileImage.mockReturnValue({
      mutateAsync: mockUpload,
      isPending: false,
    });
    renderPage();
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const bigFile = new File(
      [new ArrayBuffer(MAX_FILE_SIZE + 1)],
      'big.jpg',
      { type: 'image/jpeg' },
    );
    await userEvent.upload(fileInput, bigFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '파일 크기가 너무 커요.',
    );
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('삭제 실패 시 에러 토스트가 표시된다', async () => {
    mockedUseStudentProfile.mockReturnValue({
      data: {
        nickname: '테스트',
        profileImageUrl: 'https://cdn.moadong.com/test.jpg',
      },
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    });
    mockedUseDeleteProfileImage.mockReturnValue({
      mutateAsync: jest.fn().mockRejectedValue(new Error('삭제 실패')),
      isPending: false,
    });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: '초기화' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이미지 삭제에 실패했어요. 다시 시도해 주세요.',
    );
  });
});

describe('ProfileSetupPage — 에러 상태', () => {
  beforeEach(() => {
    mockedUseDevice.mockReturnValue({
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      isLaptop: false,
    });
    mockedUseUpdateStudentProfile.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    mockedUseUploadProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    mockedUseDeleteProfileImage.mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    });
    mockedUseStudentProfile.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: jest.fn(),
    });
  });

  it('조회 실패 시 안내 문구와 다시 시도 버튼이 표시된다', () => {
    renderPage();

    expect(
      screen.getByText('프로필 정보를 불러오지 못했어요.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '다시 시도' }),
    ).toBeInTheDocument();
  });

  it('다시 시도 버튼을 누르면 refetch가 호출된다', async () => {
    const mockRefetch = jest.fn();
    mockedUseStudentProfile.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: mockRefetch,
    });

    renderPage();

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('모바일 에러 화면에 WebviewTopBar가 표시된다', () => {
    renderPage();

    expect(screen.getByText('프로필 설정')).toBeInTheDocument();
  });

  it('데스크탑 에러 화면에 Header가 표시된다', () => {
    mockedUseDevice.mockReturnValue({
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isLaptop: false,
    });

    renderPage();

    expect(screen.getByTestId('header')).toBeInTheDocument();
  });
});
