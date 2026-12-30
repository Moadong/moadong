import { MemoryRouter } from 'react-router-dom';
import type { Meta, StoryObj } from '@storybook/react';
import { INITIAL_VIEWPORTS } from 'storybook/viewport';
import Popup from './Popup';
import { MAILBOX_OPEN_POPUP } from './popupConfigs';

const clearPopupState = () => {
  sessionStorage.removeItem(MAILBOX_OPEN_POPUP.sessionKey);
  localStorage.removeItem(MAILBOX_OPEN_POPUP.storageKey);
};

const meta = {
  title: 'Pages/MainPage/Components/Popup',
  component: Popup,
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: INITIAL_VIEWPORTS,
      defaultViewport: 'iphone6',
    },
    docs: {
      description: {
        component: '앱 웹뷰의 메인에서 노출되는 우체통 안내 팝업입니다.',
      },
    },
  },
  decorators: [
    (Story) => {
      clearPopupState();
      return (
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      );
    },
  ],
  // defaultViewport는 Chromatic 스냅샷 폭에 쓰이고, Storybook 10 화면은 globals.viewport를 읽는다.
  globals: { viewport: { value: 'iphone6', isRotated: false } },
  tags: ['autodocs'],
} satisfies Meta<typeof Popup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    configs: [MAILBOX_OPEN_POPUP],
  },
};
