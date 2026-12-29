import { useLayoutEffect, useRef, useState } from 'react';

const ADD_BUTTON = -1;

// 추가·삭제를 요청한 경우에만 렌더링된 순서로 포커스를 옮긴다.
export function useRowFocus(count: number) {
  const targets = useRef(new Map<number, HTMLElement>());
  const pending = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (pending.current === null) return;
    const target = targets.current.get(pending.current);
    pending.current = null;
    target?.focus();
  }, [count]);

  const register = (index: number, element: HTMLElement | null) => {
    if (element) targets.current.set(index, element);
    else targets.current.delete(index);
  };

  return {
    registerAdd: (element: HTMLButtonElement | null) =>
      register(ADD_BUTTON, element),
    register,
    focusAfterAdd: (index = count) => {
      pending.current = index;
    },
    focusAfterDelete: (index: number) => {
      // 비면 추가 버튼, 마지막 행을 지우면 이전 행, 그 외에는 다음 행으로 이동한다.
      pending.current = count === 1 ? ADD_BUTTON : Math.min(index, count - 2);
    },
  };
}

export default function useEditableRows(count: number) {
  const focus = useRowFocus(count);
  // 화면용 키는 저장 데이터와 분리한다. 삭제된 행 뒤의 입력란도 기존 DOM을 유지한다.
  const [retained, setRetained] = useState<number[]>([]);
  const keys = retained.slice(0, count);
  while (keys.length < count) keys.push((keys[keys.length - 1] ?? -1) + 1);

  const removeRow = (index: number) => {
    setRetained(keys.filter((_, i) => i !== index));
    focus.focusAfterDelete(index);
  };
  return { ...focus, keys, removeRow };
}
