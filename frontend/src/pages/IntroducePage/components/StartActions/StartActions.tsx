// 대상별 시작 버튼: 학생은 앱 다운로드(PC는 설치 QR)·웹으로 보기, 운영진은 관리자 페이지·문의하기
import { Link } from 'react-router-dom';
import InstallQrPopover from '@/components/common/InstallQrPopover/InstallQrPopover';
import type { Audience } from '@/pages/IntroducePage/constants/audience';
import useAppDownload, {
  AppDownloadLocation,
} from '@/pages/IntroducePage/hooks/useAppDownload';
import { shouldShowInstallQr } from '@/utils/installQr';
import isInAppWebView from '@/utils/isInAppWebView';
import * as Styled from './StartActions.styles';

const CLUB_CONTACT_LINK = 'https://open.kakao.com/o/s21dRWjh';

const DownloadIcon = () => (
  <svg
    viewBox='0 0 24 24'
    width='18'
    height='18'
    fill='none'
    aria-hidden='true'
  >
    <path
      d='M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

const ArrowIcon = () => (
  <svg
    viewBox='0 0 24 24'
    width='16'
    height='16'
    fill='none'
    aria-hidden='true'
  >
    <path
      d='M5 12h14m0 0-5-5m5 5-5 5'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

/** PC에서는 폰으로 찍을 설치 QR 카드를 버튼에 붙여 띄운다 */
const DesktopDownload = ({ location }: { location: AppDownloadLocation }) => {
  const download = useAppDownload(location);

  return (
    <InstallQrPopover
      // 맨 아래 시작 버튼에서는 섹션이 아래를 잘라 내므로 카드를 위로 연다
      openUpward={location === 'footer'}
      onOpen={() => download('qr')}
      renderTrigger={(triggerProps) => (
        <Styled.Primary {...triggerProps}>
          <DownloadIcon />앱 다운로드
        </Styled.Primary>
      )}
    />
  );
};

interface StartActionsProps {
  audience: Audience;
  /** 어느 자리의 버튼인지 (분석 속성) */
  location: AppDownloadLocation;
}

const StartActions = ({ audience, location }: StartActionsProps) => {
  const openStore = useAppDownload(location);

  if (audience === 'club') {
    return (
      <Styled.Actions>
        <Styled.Primary as={Link} to='/admin/login'>
          관리자 페이지 시작하기
          <ArrowIcon />
        </Styled.Primary>
        <Styled.Secondary
          as='a'
          href={CLUB_CONTACT_LINK}
          target='_blank'
          rel='noopener noreferrer'
        >
          등록 문의하기
        </Styled.Secondary>
      </Styled.Actions>
    );
  }

  // 앱 안에서 열었으면 이미 앱이 있으니 앱 다운로드·웹으로 보기 버튼이 필요 없다
  if (isInAppWebView()) return null;

  return (
    <Styled.Actions>
      {shouldShowInstallQr() ? (
        <DesktopDownload location={location} />
      ) : (
        <Styled.Primary onClick={() => openStore()}>
          <DownloadIcon />앱 다운로드
        </Styled.Primary>
      )}
      <Styled.Secondary as={Link} to='/'>
        웹에서 바로 보기
        <ArrowIcon />
      </Styled.Secondary>
    </Styled.Actions>
  );
};

export default StartActions;
