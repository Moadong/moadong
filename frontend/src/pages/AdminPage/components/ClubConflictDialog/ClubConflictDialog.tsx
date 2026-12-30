import styled from 'styled-components';
import Modal from '@/components/common/Modal/Modal';
import type useClubInfoDraft from '@/pages/AdminPage/hooks/useClubInfoDraft';
import { Field, Fields, labels } from '@/pages/AdminPage/utils/clubInfoDraft';
import { semesterName } from '@/pages/AdminPage/utils/semesterName';
import { colors } from '@/styles/theme/colors';
import { setTypography, typography } from '@/styles/theme/typography';

const Panel = styled.section`
  width: min(440px, 92vw);
  max-height: 85dvh;
  overflow: auto;
  padding: 20px;
  background: ${colors.base.white};
  color: ${colors.gray[700]};
  border-radius: 14px;
  ${setTypography(typography.paragraph.p5)};
  h2 {
    ${setTypography(typography.title.title6)};
    color: ${colors.base.black};
  }
  h3 {
    margin-top: 16px;
  }
  p {
    margin: 6px 0;
  }
  pre {
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: 10px;
    background: ${colors.gray[100]};
    border-radius: 8px;
    max-height: 20dvh;
    overflow: auto;
  }
  footer {
    display: flex;
    margin-top: 12px;
    gap: 8px;
  }
  button {
    flex: 1;
    padding: 12px 4px;
    border-radius: 8px;
    background: ${colors.gray[100]};
    cursor: pointer;
  }
  button:last-child {
    color: ${colors.primary[800]};
  }
`;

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

type Props = { conflict: ReturnType<typeof useClubInfoDraft>['conflict'] };
export default function ClubConflictDialog({ conflict }: Props) {
  if (!conflict) return null;
  const { field, latest, mine, choose, close } = conflict;
  return (
    <Modal isOpen onClose={close} closeOnBackdrop={false}>
      <Panel
        role='dialog'
        aria-modal='true'
        aria-labelledby='club-conflict-title'
      >
        <h2 id='club-conflict-title'>{labels[field]} 항목이 변경됐어요</h2>
        <p>남길 내용을 선택해주세요. 내 초안은 저장하기를 눌러야 반영돼요.</p>
        <h3>최신 내용</h3>
        <pre tabIndex={0}>{display(latest)}</pre>
        <h3>내 초안</h3>
        <pre tabIndex={0}>{display(mine)}</pre>
        <footer>
          <button type='button' onClick={() => choose('latest')}>
            최신 내용 사용
          </button>
          <button type='button' onClick={() => choose('mine')}>
            내 초안 유지
          </button>
        </footer>
      </Panel>
    </Modal>
  );
}
