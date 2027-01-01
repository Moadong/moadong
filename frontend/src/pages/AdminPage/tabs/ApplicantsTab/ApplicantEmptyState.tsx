import Button from '@/components/common/Button/Button';
import type { ApplicantEmptyReason } from '@/hooks/useApplicantList';
import { EmptyLabel, EmptyState } from './ApplicantEmptyState.styles';

const messages = {
  noApplicants: '아직 지원자가 없어요',
  search: '검색 결과가 없어요',
  filter: '조건에 맞는 지원자가 없어요',
};

interface ApplicantEmptyStateProps {
  id?: string;
  reason: ApplicantEmptyReason;
  onClearFilter: () => void;
}

const ApplicantEmptyState = ({
  id,
  reason,
  onClearFilter,
}: ApplicantEmptyStateProps) => (
  <EmptyState>
    <EmptyLabel id={id} role='status'>
      {messages[reason]}
    </EmptyLabel>
    {reason === 'filter' && <Button onClick={onClearFilter}>필터 해제</Button>}
  </EmptyState>
);

export default ApplicantEmptyState;
