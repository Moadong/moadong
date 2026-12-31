import type { Meta, StoryObj } from '@storybook/react';
import * as EditStyled from '../../ApplicationEditTab.styles';
import AiDraftCoachmark from './AiDraftCoachmark';

const meta = {
  title:
    'Pages/AdminPage/tabs/ApplicationTab/ApplicationEditTab/components/AiDraftCoachmark',
  component: AiDraftCoachmark,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  // 말풍선은 AI 버튼 아래에 absolute로 붙으므로 실제 화면처럼 버튼과 같은 상자 안에 그린다
  decorators: [
    (Story) => (
      <div style={{ width: '360px', height: '220px', display: 'flex' }}>
        <div style={{ marginLeft: 'auto' }}>
          <EditStyled.AiDraftActions>
            <EditStyled.AiDraftRemaining>
              이번 달 3회 남음
            </EditStyled.AiDraftRemaining>
            <EditStyled.AiDraftButton type='button'>
              <span aria-hidden='true'>✦</span> AI로 초안 생성
            </EditStyled.AiDraftButton>
            <Story />
          </EditStyled.AiDraftActions>
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof AiDraftCoachmark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    descriptionId: 'ai-draft-coachmark-description',
    onDismiss: () => {},
  },
};
