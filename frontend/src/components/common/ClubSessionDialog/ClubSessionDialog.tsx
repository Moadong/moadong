import { useState } from 'react';
import BlockingSessionDialog from '@/components/common/BlockingSessionDialog/BlockingSessionDialog';
import * as Styled from '@/components/common/ClubConflictDialog/ClubConflictDialog.styles';

// 편집기를 언마운트하면 모바일 하위 화면의 입력이 사라진다. 기존 화면은 가리고 조작을 막는다.
export default function ClubSessionDialog({
  resume,
}: {
  resume: () => Promise<boolean>;
}) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  async function check() {
    setChecking(true);
    try {
      if (!(await resume()))
        setError(
          '편집하던 계정과 일치하지 않아요. 로그인 상태를 확인해주세요.',
        );
    } catch {
      setError('계정을 확인할 수 없어요. 로그인과 네트워크를 확인해주세요.');
    } finally {
      setChecking(false);
    }
  }
  function reload() {
    if (
      window.confirm(
        '이 화면의 미저장 내용을 버리고 현재 계정으로 다시 불러올까요?',
      )
    ) {
      window.location.reload();
    }
  }
  return (
    <BlockingSessionDialog titleId='session-title'>
      <Styled.Panel>
        <Styled.Title id='session-title'>계정 확인이 필요해요</Styled.Title>
        <Styled.Guide>
          저장을 잠시 중단했어요. 이 화면을 열어 둔 채 다른 탭에서 편집하던
          계정으로 로그인한 뒤 계정을 확인해주세요.
        </Styled.Guide>
        <Styled.Guide>
          이미 저장을 눌렀다면 저장 결과를 먼저 확인해주세요.
        </Styled.Guide>
        <a href='/admin' target='_blank' rel='noopener noreferrer'>
          새 탭에서 관리자 화면 열기
        </a>
        {error && <Styled.Guide role='alert'>{error}</Styled.Guide>}
        <Styled.Actions>
          <Styled.Action disabled={checking} onClick={reload}>
            새로 불러오기
          </Styled.Action>
          <Styled.Action $primary disabled={checking} onClick={check}>
            {checking ? '확인 중' : '계정 확인'}
          </Styled.Action>
        </Styled.Actions>
      </Styled.Panel>
    </BlockingSessionDialog>
  );
}
