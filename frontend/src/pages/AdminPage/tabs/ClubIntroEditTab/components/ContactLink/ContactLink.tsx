import styled from 'styled-components';
import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import { semanticColors } from '@/styles/theme/semanticColors';
import { setTypography, typography } from '@/styles/theme/typography';

const Link = styled.a`
  align-self: flex-end;
  color: ${semanticColors.fg.neutralSecondary};
  padding: 8px 0;
  text-underline-offset: 3px;
  ${setTypography(typography.paragraph.p5)}
`;

const ContactLink = () => (
  <Link
    href={ADMIN_CONTACT_OPEN_CHAT_URL}
    target='_blank'
    rel='noopener noreferrer'
    aria-label='운영진 문의, 카카오 오픈채팅 새 창 열기'
  >
    운영진 문의
  </Link>
);

export default ContactLink;
