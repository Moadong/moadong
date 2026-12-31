import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import logo from '@/assets/images/logos/moadong_name_logo.svg';
import { studentAppLink } from '@/routes/studentAppLink';
import { getAppStoreLink } from '@/utils/appStoreLink';
import { getAppDownloadQrUrl, isStoreDevice } from '@/utils/installQr';
import * as Styled from './OpenAppPage.styles';

export default function OpenAppPage() {
  const { pathname, search, hash } = useLocation();
  const mobile = isStoreDevice();
  const store = getAppStoreLink('introduce');
  const path = pathname + search + hash;
  const appUrl = studentAppLink(path);
  useEffect(() => {
    if (
      mobile &&
      pathname === '/introduce' &&
      new URLSearchParams(search).get('download') === 'app'
    ) {
      window.location.replace(store);
    }
  }, [mobile, pathname, search, store]);

  return (
    <Styled.Page>
      <img src={logo} alt='모아동' width={112} />
      <h1>모아동 앱에서 이어보세요</h1>
      {mobile ? (
        <>
          <p>앱에서 로그인하면 이 페이지를 볼 수 있어요.</p>
          <Styled.Action href={appUrl}>앱에서 열기</Styled.Action>
          <Styled.Store href={store}>앱 설치하기</Styled.Store>
        </>
      ) : (
        <>
          <p>휴대폰으로 QR 코드를 스캔해 앱을 설치해 주세요.</p>
          <Styled.Qr>
            <QRCodeSVG
              value={getAppDownloadQrUrl()}
              size={156}
              title='모아동 앱 설치 QR 코드'
            />
          </Styled.Qr>
        </>
      )}
      <Link to='/'>홈으로 돌아가기</Link>
    </Styled.Page>
  );
}
