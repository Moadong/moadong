import * as Styled from './AiDraftCoachmark.styles';

interface AiDraftCoachmarkProps {
  /** 버튼의 aria-describedby가 가리킬 본문 id. 루트는 aria-label이 있어 본문 대신 그 이름이 읽힌다 */
  descriptionId: string;
  onDismiss: () => void;
}

const AiDraftCoachmark = ({
  descriptionId,
  onDismiss,
}: AiDraftCoachmarkProps) => (
  <Styled.Coachmark role='status' aria-label='AI 초안 생성 안내'>
    <Styled.Title>AI로 지원서 초안을 만들어 보세요</Styled.Title>
    <Styled.Body id={descriptionId}>
      등록한 동아리 정보로 지원서 질문을 채워 줘요. 매달 3회까지 쓸 수 있어요.
    </Styled.Body>
    <Styled.DismissButton type='button' onClick={onDismiss}>
      확인
    </Styled.DismissButton>
  </Styled.Coachmark>
);

export default AiDraftCoachmark;
