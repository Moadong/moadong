import { useNavigate } from 'react-router-dom';
import { logout } from '@/apis/auth';
import { sessionRevision } from '@/apis/auth/adminSession';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useAdminSession } from './useAdminSession';

const useLogout = () => {
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  const revision = useAdminSession();

  const handleLogout = async () => {
    const confirmed = window.confirm('정말 로그아웃하시겠습니까?');
    if (!confirmed) return;

    try {
      const completed = await logout(revision);
      if (completed !== sessionRevision()) return;
      trackEvent(ADMIN_EVENT.LOGOUT_BUTTON_CLICKED);
      navigate('/admin/login', { replace: true });
    } catch {
      if (revision !== sessionRevision()) return;
      alert('로그아웃에 실패했습니다.');
    }
  };

  return { handleLogout };
};

export default useLogout;
