import Modal from '@/components/common/Modal/Modal';
import * as Styled from './ClubConflictDialog.styles';

interface Props {
  label: string;
  latest: string;
  mine: string;
  choose: (choice: 'latest' | 'mine') => void;
  close: () => void;
}

export default function ClubConflictDialog({
  label,
  latest,
  mine,
  choose,
  close,
}: Props) {
  return (
    <Modal isOpen onClose={close} closeOnBackdrop={false}>
      <Styled.Panel
        role='dialog'
        aria-modal='true'
        aria-labelledby='club-conflict-title'
      >
        <Styled.Title id='club-conflict-title'>
          {label} 항목이 변경됐어요
        </Styled.Title>
        <Styled.Guide>
          남길 내용을 선택해주세요. 내 초안은 저장하기를 눌러야 반영돼요.
        </Styled.Guide>
        <Styled.Label>최신 내용</Styled.Label>
        <Styled.Value tabIndex={0}>{latest || '(비어 있음)'}</Styled.Value>
        <Styled.Label>내 초안</Styled.Label>
        <Styled.Value tabIndex={0}>{mine || '(비어 있음)'}</Styled.Value>
        <Styled.Actions>
          <Styled.Choice $choice='latest' onClick={() => choose('latest')}>
            최신 내용 사용
          </Styled.Choice>
          <Styled.Choice $choice='mine' onClick={() => choose('mine')}>
            내 초안 유지
          </Styled.Choice>
        </Styled.Actions>
      </Styled.Panel>
    </Modal>
  );
}
