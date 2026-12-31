import { startSession } from '@/apis/auth/adminSession';
import { useAdminClubStore } from '@/store/useAdminClubStore';
import { asClubId } from '@/types/branded';

export const adminClubId = asClubId('aaaaaaaaaaaaaaaaaaaaaaaa');

export function signInAdmin() {
  startSession('test-admin', adminClubId);
  useAdminClubStore.setState({ clubId: adminClubId });
}
