import { useState } from 'react';
import { Outlet, useMatch } from 'react-router-dom';
import Header from '@/components/common/Header/Header';
import { INLINE_CONTACT_TAB_PATHS } from '@/constants/adminTabs';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { useGetApplicationList } from '@/hooks/Queries/useApplication';
import { useGetClubDetail } from '@/hooks/Queries/useClub';
import AdminContactFloatingButton from '@/pages/AdminPage/components/AdminContactFloatingButton/AdminContactFloatingButton';
import PersonalInfoConsentModal from '@/pages/AdminPage/components/PersonalInfoConsentModal/PersonalInfoConsentModal';
import SideBar from '@/pages/AdminPage/components/SideBar/SideBar';
import { useAdminClubId } from '@/store/useAdminClubStore';
import * as Styled from './AdminPage.styles';

const AdminPage = () => {
  // 입력란을 가리지 않도록 이 두 화면은 본문에서 문의 링크를 제공한다.
  const isAccountEdit = useMatch(INLINE_CONTACT_TAB_PATHS.accountEdit);
  const isClubIntro = useMatch(INLINE_CONTACT_TAB_PATHS.clubIntro);
  const { clubId } = useAdminClubId();
  const [hasConsented, setHasConsented] = useState(
    () =>
      localStorage.getItem(STORAGE_KEYS.HAS_CONSENTED_PERSONAL_INFO) === 'true',
  );
  const { data: clubDetail, error } = useGetClubDetail(clubId || '');
  useGetApplicationList(); // 지원서 목록 프리패치 (모바일 지원자 탭 첫 로딩 단축)

  if (!clubDetail) {
    return null;
  }

  if (error) return <p>Error: {error.message}</p>;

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
            <Outlet context={clubDetail} />
          </Styled.MainContent>
        </Styled.Layout>
        {!isAccountEdit && !isClubIntro && <AdminContactFloatingButton />}
      </Styled.Background>
    </>
  );
};

export default AdminPage;
