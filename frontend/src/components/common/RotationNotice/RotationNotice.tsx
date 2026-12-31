import { useState, useSyncExternalStore } from 'react';
import {
  retryRotation,
  rotationStatus,
  subscribeRotation,
} from '@/apis/auth/adminSession';
import BlockingSessionDialog from '@/components/common/BlockingSessionDialog/BlockingSessionDialog';
import * as Styled from '@/components/common/ClubConflictDialog/ClubConflictDialog.styles';

// PrivateRoute에서는 옆에 있는 편집기가 유지된다.
// 모집 기간 모달은 안내 중에 언마운트되므로 부모가 입력값을 보관한다.
export default function RotationNotice({
  children,
}: {
  children?: React.ReactNode;
}) {
  const status = useSyncExternalStore(subscribeRotation, rotationStatus);
  // 정상 갱신은 조용히 기다리고, 실패 후 재시도할 때만 안내를 유지한다.
  const [visible, setVisible] = useState(false);
  if (status === 'unavailable' && !visible) setVisible(true);
  if (status === 'ready' && visible) setVisible(false);
  if (!visible) return children ?? null;
  return (
    <BlockingSessionDialog titleId='verify-session-title'>
      <Styled.Panel>
        <Styled.Title id='verify-session-title'>
          로그인 상태를 확인할 수 없어요
        </Styled.Title>
        <Styled.Guide>
          입력한 내용은 그대로 있어요. 네트워크 연결을 확인한 뒤 다시 시도해
          주세요.
        </Styled.Guide>
        <Styled.Actions>
          <Styled.Action
            $primary
            disabled={status === 'checking'}
            onClick={() => void retryRotation()}
          >
            {status === 'checking' ? '확인 중…' : '로그인 상태 다시 확인'}
          </Styled.Action>
        </Styled.Actions>
      </Styled.Panel>
    </BlockingSessionDialog>
  );
}
