import { useNavigate } from 'react-router-dom';
import { logout } from '@/apis/auth';
import { sessionRevision, startSession } from '@/apis/auth/adminSession';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useAdminClubId } from '@/store/useAdminClubStore';

const useLogout = () => {
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  const { setClubId } = useAdminClubId();

  const handleLogout = async () => {
    const confirmed = window.confirm('정말 로그아웃하시겠습니까?');
    if (!confirmed) return;

    const revision = sessionRevision();
    try {
      await logout();
      if (revision !== sessionRevision()) return;
      trackEvent(ADMIN_EVENT.LOGOUT_BUTTON_CLICKED);
      startSession(null);
      setClubId(null);
      navigate('/admin/login', { replace: true });
    } catch {
      if (revision !== sessionRevision()) return;
      alert('로그아웃에 실패했습니다.');
    }
  };

  return { handleLogout };
};

export default useLogout;
