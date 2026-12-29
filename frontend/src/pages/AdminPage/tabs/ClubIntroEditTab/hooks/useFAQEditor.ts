import { FAQ } from '@/types/club';
import useEditableRows from './useEditableRows';

export default function useFAQEditor(
  faqs: FAQ[],
  onChange: (faqs: FAQ[]) => void,
) {
  const rows = useEditableRows(faqs.length);
  const add = () => {
    rows.focusAfterAdd();
    onChange([...faqs, { question: '', answer: '' }]);
  };
  const remove = (index: number) => {
    rows.removeRow(index);
    onChange(faqs.filter((_, i) => i !== index));
  };
  const update = (
    index: number,
    field: 'question' | 'answer',
    value: string,
  ) => {
    onChange(
      faqs.map((faq, i) => (i === index ? { ...faq, [field]: value } : faq)),
    );
  };
  return { rows, add, remove, update };
}
