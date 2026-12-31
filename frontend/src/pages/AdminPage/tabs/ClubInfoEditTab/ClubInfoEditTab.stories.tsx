import { MemoryRouter } from 'react-router-dom';
import type { Meta, StoryObj } from '@storybook/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ClubInfoEditTab from './ClubInfoEditTab';

const meta = {
  title: 'Admin/ClubInfoEditTab',
  component: ClubInfoEditTab,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      </QueryClientProvider>
    ),
  ],
} satisfies Meta<typeof ClubInfoEditTab>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
