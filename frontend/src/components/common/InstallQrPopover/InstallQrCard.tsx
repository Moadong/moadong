// 설치 QR 카드. framer-motion과 qrcode.react를 첫 로딩에서 빼려고 InstallQrPopover가 지연 로딩한다
import { AnimatePresence } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import moadongMark from '@/assets/images/logos/moadong_mobile_logo.svg';
import { getAppDownloadQrUrl } from '@/utils/installQr';
import * as Styled from './InstallQrCard.styles';

const CloseIcon = () => (
  <svg
    viewBox='0 0 24 24'
    width='14'
    height='14'
    fill='none'
    aria-hidden='true'
  >
    <path
      d='M6 6l12 12M18 6 6 18'
      stroke='currentColor'
      strokeWidth='2.2'
      strokeLinecap='round'
    />
  </svg>
);

interface InstallQrCardProps {
  id: string;
  open: boolean;
  onClose: () => void;
  openUpward: boolean;
  align: 'center' | 'right';
}

const InstallQrCard = ({
  id,
  open,
  onClose,
  openUpward,
  align,
}: InstallQrCardProps) => {
  const enterOffsetY = openUpward ? 6 : -6;

  return (
    <AnimatePresence>
      {open && (
        // 페이지를 막는 모달이 아니라 버튼에 붙은 팝오버라 dialog 역할은 두지 않는다
        <Styled.QrCard
          $openUpward={openUpward}
          $align={align}
          id={id}
          role='group'
          aria-label='모아동 앱 설치 QR 코드'
          initial={{ opacity: 0, y: enterOffsetY, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: enterOffsetY, scale: 0.97 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          <QRCodeSVG
            value={getAppDownloadQrUrl()}
            size={104}
            level='M'
            imageSettings={{
              src: moadongMark,
              width: 22,
              height: 22,
              excavate: true,
            }}
          />
          <Styled.QrText>
            QR코드를 스캔하면
            <br />
            모아동 앱을 설치할 수 있어요
          </Styled.QrText>
          <Styled.QrClose type='button' aria-label='닫기' onClick={onClose}>
            <CloseIcon />
          </Styled.QrClose>
        </Styled.QrCard>
      )}
    </AnimatePresence>
  );
};

export default InstallQrCard;
