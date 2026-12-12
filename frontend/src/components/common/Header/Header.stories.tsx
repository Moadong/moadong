import { BrowserRouter } from 'react-router-dom';
import type { Meta, StoryObj } from '@storybook/react';
import { responsiveModes } from '../../../../.storybook/modes';
import Header from './Header';

const meta = {
  title: 'Components/Common/Header',
  component: Header,
  parameters: {
    chromatic: { disableSnapshot: false, modes: responsiveModes },
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <BrowserRouter>
        <Story />
      </BrowserRouter>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof Header>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};
