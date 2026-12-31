import { BrowserRouter } from 'react-router-dom';
import type { Meta, StoryObj } from '@storybook/react';
import { responsiveModes } from '../../../../.storybook/modes';
import Footer from './Footer';

const meta = {
  title: 'Components/Common/Footer',
  component: Footer,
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
} satisfies Meta<typeof Footer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};
