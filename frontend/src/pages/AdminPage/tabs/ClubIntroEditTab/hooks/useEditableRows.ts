import { useState } from 'react';
import useRowFocus from './useRowFocus';

export default function useEditableRows(count: number) {
  const focus = useRowFocus(count);
  // 화면용 키는 저장 데이터와 분리한다. 삭제된 행 뒤의 입력란도 기존 DOM을 유지한다.
  const [retained, setRetained] = useState<number[]>([]);
  const keys = retained.slice(0, count);
  while (keys.length < count) keys.push((keys[keys.length - 1] ?? -1) + 1);

  const removeRow = (index: number, displayIndex = index) => {
    setRetained(keys.filter((_, i) => i !== index));
    focus.focusAfterDelete(displayIndex);
  };
  return { ...focus, keys, removeRow };
}
