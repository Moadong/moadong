import { useId } from 'react';
import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import { FAQ_ANSWER_MAX, FAQ_QUESTION_MAX } from '@/constants/adminFieldLimits';
import {
  FAQ_ANSWER_PLACEHOLDER,
  FAQ_QUESTION_PLACEHOLDER,
} from '@/constants/adminFieldPlaceholders';
import useAutoGrow from '@/hooks/useAutoGrow';
import { FAQ } from '@/types/club';
import useFAQEditor from '../../../hooks/useFAQEditor';
import { FAQFieldLabels } from '../../FieldLabel';
import * as Styled from './FAQEditor.styles';

interface FAQEditorProps {
  faqs: FAQ[];
  onChange: (faqs: FAQ[]) => void;
}

interface FAQItemEditorProps {
  faq: FAQ;
  index: number;
  editor: ReturnType<typeof useFAQEditor>;
}

const FAQItemEditor = ({ faq, index, editor }: FAQItemEditorProps) => {
  const id = useId();
  const answerRef = useAutoGrow(faq.answer);
  return (
    <Styled.FAQItem>
      <FAQFieldLabels id={id} index={index} faq={faq} />
      <Styled.FAQHeader>
        <Styled.FAQNumber>Q{index + 1}</Styled.FAQNumber>
        <Styled.RemoveButton
          aria-label={`FAQ ${index + 1}번 삭제`}
          onClick={() => editor.remove(index)}
        >
          <img src={clearButton} alt='' />
        </Styled.RemoveButton>
      </Styled.FAQHeader>

      <Styled.QuestionInput
        ref={(el) => editor.rows.register(index, el)}
        id={id + '-question'}
        aria-describedby={id + '-question-count'}
        placeholder={FAQ_QUESTION_PLACEHOLDER}
        value={faq.question}
        onChange={(e) => editor.update(index, 'question', e.target.value)}
        maxLength={FAQ_QUESTION_MAX}
      />

      <Styled.AnswerTextArea
        id={id + '-answer'}
        aria-describedby={id + '-answer-count'}
        ref={answerRef}
        placeholder={FAQ_ANSWER_PLACEHOLDER}
        value={faq.answer}
        onChange={(e) => editor.update(index, 'answer', e.target.value)}
        maxLength={FAQ_ANSWER_MAX}
      />

      <Styled.CharCount>
        질문: {faq.question.length}/{FAQ_QUESTION_MAX} | 답변:{' '}
        {faq.answer.length}/{FAQ_ANSWER_MAX}
      </Styled.CharCount>
    </Styled.FAQItem>
  );
};

const FAQEditor = ({ faqs, onChange }: FAQEditorProps) => {
  const editor = useFAQEditor(faqs, onChange);
  return (
    <Styled.Container>
      <Styled.Label>자주 묻는 질문 (FAQ)</Styled.Label>

      <Styled.AddButton
        ref={(el) => editor.rows.registerAdd(el)}
        onClick={editor.add}
      >
        + FAQ 추가
      </Styled.AddButton>

      {faqs.length === 0 ? (
        <Styled.EmptyState>
          FAQ를 추가하여 지원자들의 자주 묻는 질문에 답변해보세요.
        </Styled.EmptyState>
      ) : (
        <Styled.FAQList>
          {faqs.map((faq, index) => (
            <FAQItemEditor
              key={editor.rows.keys[index]}
              faq={faq}
              index={index}
              editor={editor}
            />
          ))}
        </Styled.FAQList>
      )}
    </Styled.Container>
  );
};

export default FAQEditor;
