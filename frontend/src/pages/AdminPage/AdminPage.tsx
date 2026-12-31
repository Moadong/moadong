import { useState, useSyncExternalStore } from 'react';
import { Outlet, useMatch } from 'react-router-dom';
import { sessionRevision, subscribeSession } from '@/apis/auth/adminSession';
import Header from '@/components/common/Header/Header';
import {
  ACCOUNT_EDIT_TAB_PATH,
  CLUB_INTRO_TAB_PATH,
} from '@/constants/adminTabs';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useGetApplicationList } from '@/hooks/Queries/useApplication';
import { useGetClubDetail } from '@/hooks/Queries/useClub';
import { useAdminSession } from '@/hooks/useAdminSession';
import AdminContactFloatingButton from '@/pages/AdminPage/components/AdminContactFloatingButton/AdminContactFloatingButton';
import PersonalInfoConsentModal from '@/pages/AdminPage/components/PersonalInfoConsentModal/PersonalInfoConsentModal';
import SessionChangedNotice from '@/pages/AdminPage/components/SessionChangedNotice/SessionChangedNotice';
import SideBar from '@/pages/AdminPage/components/SideBar/SideBar';
import { useAdminClubId } from '@/store/useAdminClubStore';
import * as Styled from './AdminPage.styles';

const AdminPage = () => {
  // 입력란을 가리지 않도록 이 두 화면은 본문에서 문의 링크를 제공한다.
  const isAccountEdit = useMatch(ACCOUNT_EDIT_TAB_PATH);
  const isClubIntro = useMatch(CLUB_INTRO_TAB_PATH);
  const { clubId } = useAdminClubId();
  const [hasConsented, setHasConsented] = useState(
    () =>
      localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO) === 'true',
  );
  const { data: clubDetail, error } = useGetClubDetail(clubId || '');
  const revision = useAdminSession();
  const changed =
    useSyncExternalStore(subscribeSession, sessionRevision) !== revision;
  useGetApplicationList(!changed); // 지원서 목록 프리패치 (모바일 지원자 탭 첫 로딩 단축)

  // 동의 전 계정이 바뀌면 이전 세션의 동의 모달에서 제출하지 못하도록 닫는다.
  if (changed && !hasConsented) return <SessionChangedNotice />;
  // 재조회 실패 시 기존 상세 정보가 있으면 편집기를 유지해 미저장 초안을 보호한다.
  if (!clubDetail) return error ? <p>Error: {error.message}</p> : null;

  return (
    <>
      <Header hideOn={['mobile', 'tablet']} />
      {!hasConsented && (
        <PersonalInfoConsentModal
          clubName={clubDetail.name}
          onConsent={() => setHasConsented(true)}
        />
      )}
      <Styled.Background>
        <Styled.Layout>
          <SideBar />
          <Styled.MainContent>
            <Outlet key={clubDetail.id} context={clubDetail} />
          </Styled.MainContent>
        </Styled.Layout>
        {!isAccountEdit && !isClubIntro && <AdminContactFloatingButton />}
      </Styled.Background>
    </>
  );
};

export default AdminPage;
