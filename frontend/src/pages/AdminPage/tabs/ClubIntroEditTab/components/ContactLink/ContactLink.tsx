import { ADMIN_CONTACT_OPEN_CHAT_URL } from '@/pages/AdminPage/constants/adminContact';
import * as Styled from './ContactLink.styles';

const ContactLink = () => (
  <Styled.Link
    href={ADMIN_CONTACT_OPEN_CHAT_URL}
    target='_blank'
    rel='noopener noreferrer'
    aria-label='운영진 문의, 카카오 오픈채팅 새 창 열기'
  >
    운영진 문의
  </Styled.Link>
);

export default ContactLink;
