import styled from 'styled-components';
import { FAQ_ANSWER_MAX, FAQ_QUESTION_MAX } from '@/constants/adminFieldLimits';
import { FAQ } from '@/types/club';

export const FieldLabel = styled.label`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

export function FAQFieldLabels({
  id,
  index,
  faq,
}: {
  id: string;
  index: number;
  faq: FAQ;
}) {
  return (
    <>
      <FieldLabel htmlFor={id + '-question'}>FAQ {index + 1}번 질문</FieldLabel>
      <FieldLabel htmlFor={id + '-answer'}>FAQ {index + 1}번 답변</FieldLabel>
      <span hidden id={id + '-question-count'}>
        {faq.question.length}자 입력, 최대 {FAQ_QUESTION_MAX}자
      </span>
      <span hidden id={id + '-answer-count'}>
        {faq.answer.length}자 입력, 최대 {FAQ_ANSWER_MAX}자
      </span>
    </>
  );
}
