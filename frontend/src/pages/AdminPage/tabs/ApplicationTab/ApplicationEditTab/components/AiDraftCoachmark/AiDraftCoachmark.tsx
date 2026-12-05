import * as Styled from './AiDraftCoachmark.styles';

interface AiDraftCoachmarkProps {
  id: string;
  onDismiss: () => void;
}

const AiDraftCoachmark = ({ id, onDismiss }: AiDraftCoachmarkProps) => (
  <Styled.Coachmark id={id} role='status' aria-label='AI 초안 생성 안내'>
    <Styled.Title>AI로 지원서 초안을 만들어 보세요</Styled.Title>
    <Styled.Body>
      등록한 동아리 정보로 지원서 질문을 채워 줘요. 매달 3회까지 쓸 수 있어요.
    </Styled.Body>
    <Styled.DismissButton type='button' onClick={onDismiss}>
      확인
    </Styled.DismissButton>
  </Styled.Coachmark>
);

export default AiDraftCoachmark;
