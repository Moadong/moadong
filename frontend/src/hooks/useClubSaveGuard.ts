import { useContext, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getClubIdByToken } from '@/apis/auth';
import {
  AdminSessionChanged,
  confirmOwner,
  sessionRevision,
  subscribeSession,
} from '@/apis/auth/adminSession';
import { queryKeys } from '@/constants/queryKeys';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { ApiError } from '@/errors';
import { ResumeSessionContext } from '@/hooks/useAdminSession';
import { useAdminClubStore } from '@/store/useAdminClubStore';

const message =
  '로그인 계정을 확인할 때까지 저장을 중단했어요. 편집하던 계정으로 로그인해 주세요.';

export default function useClubSaveGuard(id?: string, isAdminVerified = true) {
  const resumeSession = useContext(ResumeSessionContext);
  const client = useQueryClient();
  const revision = useSyncExternalStore(subscribeSession, sessionRevision);
  const [editing, setEditing] = useState(revision);
  const [locked, setLocked] = useState(false);
  const owner = useAdminClubStore((state) => state.clubId);
  const blocked =
    locked ||
    !isAdminVerified ||
    editing !== revision ||
    !id ||
    id !== owner ||
    !localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);

  function current() {
    return (
      !blocked &&
      editing === sessionRevision() &&
      useAdminClubStore.getState().clubId === id
    );
  }

  function handleError(error: unknown, notify: (message: string) => void) {
    // 이전 요청이 늦게 실패해도 재확인까지 마친 편집기를 다시 잠그지 않는다.
    if (!current()) return true;
    if (
      error instanceof AdminSessionChanged ||
      (error instanceof ApiError &&
        error.status === 409 &&
        error.errorCode === '600-23')
    ) {
      setLocked(true);
      notify(message);
      return true;
    }
    return false;
  }

  async function resume() {
    const next = sessionRevision();
    if (!id || !localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)) return false;
    const key = queryKeys.auth.adminClubId(id, next);
    await client.cancelQueries({ queryKey: key, exact: true });
    const actual = await getClubIdByToken();
    if (actual !== id) return false;
    confirmOwner(next, actual);
    client.setQueryData(key, actual);
    useAdminClubStore.getState().setClubId(actual);
    resumeSession?.(next);
    setEditing(next);
    setLocked(false);
    return true;
  }

  return { current, handleError, isLocked: blocked && !!id, resume };
}
