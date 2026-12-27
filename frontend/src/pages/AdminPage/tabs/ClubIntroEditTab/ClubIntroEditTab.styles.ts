import styled from 'styled-components';
import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 60px;
`;

export const ContactLink = styled.a.attrs({
  href: ADMIN_CONTACT_OPEN_CHAT_URL,
  target: '_blank',
  rel: 'noopener noreferrer',
  'aria-label': '모아동 운영진 카카오 오픈채팅 열기',
})`
  align-self: flex-end;
  color: ${semanticColors.fg.neutralSecondary};
  padding: 8px 0;
  text-underline-offset: 3px;
  ${setTypography(typography.paragraph.p5)}
`;
