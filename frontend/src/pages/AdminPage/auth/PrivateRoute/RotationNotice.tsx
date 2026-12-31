import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import {
  retryRotation,
  rotationStatus,
  subscribeRotation,
} from '@/apis/auth/adminSession';
import * as Styled from '@/components/common/ClubConflictDialog/ClubConflictDialog.styles';

// 기존 편집기를 그대로 둬서 재확인 뒤에도 입력값과 포커스가 유지된다.
export default function RotationNotice() {
  const status = useSyncExternalStore(subscribeRotation, rotationStatus);
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || status === 'ready') return;
    if (status === 'unavailable' && !dialog.open) dialog.showModal();
    if (status === 'checking' && !dialog.open) return;
    return () => {
      if (rotationStatus() === 'ready') dialog.close();
    };
  }, [status]);
  if (status === 'ready') return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby='verify-session-title'
      onCancel={(e) => e.preventDefault()}
      style={{ padding: 0, border: 0, borderRadius: 14, margin: 'auto' }}
    >
      <Styled.Panel>
        <Styled.Title id='verify-session-title'>
          로그인 상태를 확인할 수 없어요
        </Styled.Title>
        <Styled.Guide>
          입력한 내용은 그대로 있어요. 네트워크 연결을 확인한 뒤 다시 시도해
          주세요.
        </Styled.Guide>
        <Styled.Actions>
          <Styled.Choice
            $choice='mine'
            disabled={status === 'checking'}
            onClick={() => void retryRotation()}
          >
            {status === 'checking' ? '확인 중…' : '로그인 상태 다시 확인'}
          </Styled.Choice>
        </Styled.Actions>
      </Styled.Panel>
    </dialog>
  );
}
