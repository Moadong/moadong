import MailboxOpenImage from '@/assets/images/popup/mailbox-open.webp';
import { USER_EVENT } from '@/constants/eventName';
import { PopupConfig } from '@/utils/popupUtils';

/** 앱 전용 — MainPage에서 웹뷰 분기로만 넘긴다 */
export const MAILBOX_OPEN_POPUP: PopupConfig = {
  id: 'mailbox_open',
  storageKey: 'mainpage_mailbox_popup_hidden_date',
  sessionKey: 'mainpage_mailbox_popup_closed',
  daysToHide: 7,
  image: MailboxOpenImage,
  imageAlt: '모아동 우체통 OPEN',
  to: '/feedback',
  onImageClick: (trackEvent) => {
    trackEvent(USER_EVENT.FEEDBACK_ENTRY_CLICKED, { source: 'main_popup' });
  },
};
