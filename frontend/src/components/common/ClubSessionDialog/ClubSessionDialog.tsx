import { useLayoutEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import * as Styled from '@/components/common/ClubConflictDialog/ClubConflictDialog.styles';
import { colors } from '@/styles/theme/colors';
import { Z_INDEX } from '@/styles/zIndex';

const Screen = styled.dialog`
  padding: 0;
  border: 0;
  border-radius: 14px;
  margin: auto;
  &[open] {
    position: fixed;
    inset: 0;
    z-index: ${Z_INDEX.toast + 1};
    display: grid;
    place-items: center;
    max-width: none;
    max-height: none;
    width: 100%;
    height: 100%;
    background: ${colors.base.white};
  }
  &::backdrop {
    background: ${colors.base.white};
  }
`;

// 편집기를 언마운트하면 모바일 하위 화면의 입력이 사라진다. 기존 화면은 가리고 조작을 막는다.
export default function ClubSessionDialog({
  resume,
}: {
  resume: () => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  useLayoutEffect(() => {
    const element = dialog.current!;
    if (!element.showModal) {
      element.open = true;
      return;
    }
    element.showModal();
    return () => element.close();
  }, []);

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
    <Screen
      ref={dialog}
      data-overlay-kind='blocking'
      aria-modal='true'
      aria-labelledby='session-title'
      onCancel={(event) => event.preventDefault()}
    >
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
          <Styled.Choice $choice='latest' disabled={checking} onClick={reload}>
            새로 불러오기
          </Styled.Choice>
          <Styled.Choice $choice='mine' disabled={checking} onClick={check}>
            {checking ? '확인 중' : '계정 확인'}
          </Styled.Choice>
        </Styled.Actions>
      </Styled.Panel>
    </Screen>
  );
}
