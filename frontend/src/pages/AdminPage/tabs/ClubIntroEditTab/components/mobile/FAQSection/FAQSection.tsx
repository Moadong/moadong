import { useId } from 'react';
import closeCircleIcon from '@/assets/images/icons/close_circle_icon.svg';
import { FAQ_ANSWER_MAX, FAQ_QUESTION_MAX } from '@/constants/adminFieldLimits';
import {
  FAQ_ANSWER_PLACEHOLDER,
  FAQ_QUESTION_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import AddItemButton from '@/pages/AdminPage/components/AddItemButton/AddItemButton';
import ClearableTextArea from '@/pages/AdminPage/components/ClearableTextArea/ClearableTextArea';
import ClearButton from '@/pages/AdminPage/components/ClearButton';
import { FAQ } from '@/types/club';
import useFAQEditor from '../../../hooks/useFAQEditor';
import { FAQFieldLabels } from '../../FieldLabel';
import * as Styled from './FAQSection.styles';

interface FAQItemEditorProps {
  faq: FAQ;
  index: number;
  editor: ReturnType<typeof useFAQEditor>;
}

const FAQItemEditor = ({ faq, index, editor }: FAQItemEditorProps) => {
  const id = useId();

  return (
    <Styled.FAQCard>
      <FAQFieldLabels id={id} index={index} faq={faq} />
      <Styled.QuestionRow>
        <Styled.QuestionContent data-intro-scroll=''>
          <Styled.FAQNumber>Q{index + 1}</Styled.FAQNumber>
          <Styled.QuestionInput
            ref={(el) => editor.rows.register(index, el)}
            id={id + '-question'}
            aria-describedby={id + '-question-count'}
            value={faq.question}
            onChange={(e) => editor.update(index, 'question', e.target.value)}
            placeholder={FAQ_QUESTION_PLACEHOLDER}
            maxLength={FAQ_QUESTION_MAX}
          />
        </Styled.QuestionContent>
        <ClearButton
          aria-label={`FAQ ${index + 1}번 삭제`}
          onClick={() => editor.remove(index)}
          type='button'
        >
          <img src={closeCircleIcon} alt='' />
        </ClearButton>
      </Styled.QuestionRow>
      <Styled.AnswerWrapper>
        <Styled.AnswerCard data-intro-scroll=''>
          <ClearableTextArea
            id={id + '-answer'}
            describedBy={id + '-answer-count'}
            clearLabel={`FAQ ${index + 1}번 답변 지우기`}
            value={faq.answer}
            onChange={(value) => editor.update(index, 'answer', value)}
            placeholder={FAQ_ANSWER_PLACEHOLDER}
            maxLength={FAQ_ANSWER_MAX}
          />
        </Styled.AnswerCard>
        <Styled.CharCount>
          질문: {faq.question.length}/{FAQ_QUESTION_MAX} | 답변:{' '}
          {faq.answer.length}/{FAQ_ANSWER_MAX}
        </Styled.CharCount>
      </Styled.AnswerWrapper>
    </Styled.FAQCard>
  );
};

interface FAQSectionProps {
  faqs: FAQ[];
  onChange: (faqs: FAQ[]) => void;
}

const FAQSection = ({ faqs, onChange }: FAQSectionProps) => {
  const editor = useFAQEditor(faqs, onChange);
  return (
    <Styled.Wrapper>
      <Styled.Header>
        <Styled.Label>자주 묻는 질문(FAQ)</Styled.Label>
      </Styled.Header>
      {faqs.length === 0 ? (
        <Styled.EmptyCard>
          <Styled.EmptyDescription>
            지원자들의 자주 묻는 질문에 답변해보세요
          </Styled.EmptyDescription>
          <AddItemButton
            withIcon
            ref={(el) => editor.rows.registerAdd(el)}
            onClick={editor.add}
            type='button'
          >
            FAQ 추가
          </AddItemButton>
        </Styled.EmptyCard>
      ) : (
        <>
          {faqs.map((faq, index) => (
            <FAQItemEditor
              key={editor.rows.keys[index]}
              faq={faq}
              index={index}
              editor={editor}
            />
          ))}
          <AddItemButton
            withIcon
            ref={(el) => editor.rows.registerAdd(el)}
            onClick={editor.add}
            type='button'
          >
            FAQ 추가
          </AddItemButton>
        </>
      )}
    </Styled.Wrapper>
  );
};

export default FAQSection;
