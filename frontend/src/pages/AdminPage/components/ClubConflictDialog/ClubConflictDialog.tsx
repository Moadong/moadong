import Modal from '@/components/common/Modal/Modal';
import { Field, Fields, labels } from '@/pages/AdminPage/utils/clubInfoDraft';
import { semesterName } from '@/pages/AdminPage/utils/semesterName';
import * as Styled from './ClubConflictDialog.styles';

function display(value: Fields[Field]) {
  if (typeof value === 'string') return value || '(비어 있음)';
  return (
    value
      .map((item) => {
        if (typeof item === 'string') return item;
        if ('question' in item)
          return '질문  ' + item.question + '\n답변  ' + item.answer;
        return semesterName(item) + '  ' + item.achievements.join(', ');
      })
      .join('\n') || '(비어 있음)'
  );
}

interface Props {
  field: Field | '모집 기간' | '모집 대상';
  latest: Fields[Field];
  mine: Fields[Field];
  choose: (choice: 'latest' | 'mine') => void;
  close: () => void;
}

export default function ClubConflictDialog({
  field,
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
          {field === '모집 기간' || field === '모집 대상'
            ? field
            : labels[field]}{' '}
          항목이 변경됐어요
        </Styled.Title>
        <Styled.Guide>
          남길 내용을 선택해주세요. 내 초안은 저장하기를 눌러야 반영돼요.
        </Styled.Guide>
        <Styled.Label>최신 내용</Styled.Label>
        <Styled.Value tabIndex={0}>{display(latest)}</Styled.Value>
        <Styled.Label>내 초안</Styled.Label>
        <Styled.Value tabIndex={0}>{display(mine)}</Styled.Value>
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
