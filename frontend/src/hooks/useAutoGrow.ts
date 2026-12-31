import { useEffect, useRef } from 'react';

export type AutoGrowMode = 'direct' | 'mirror';

// 긴 글 편집 중 실제 입력란을 잠시 줄이면 웹뷰가 스크롤 위치를 바꿀 수 있다.
function measureMirror(el: HTMLTextAreaElement) {
  const mirror = document.createElement('textarea');
  mirror.className = el.className;
  mirror.rows = el.rows;
  mirror.placeholder = el.placeholder;
  mirror.wrap = el.wrap;
  mirror.tabIndex = -1;
  mirror.readOnly = true;
  mirror.setAttribute('aria-hidden', 'true');
  mirror.setAttribute('inert', '');
  Object.assign(mirror.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    width: getComputedStyle(el).width,
    height: 'auto',
  });
  mirror.value = el.value;
  // 같은 부모의 서체와 동일한 CSS를 사용하되 문서 흐름에서는 제외한다.
  el.after(mirror);
  try {
    return mirror.scrollHeight;
  } finally {
    mirror.remove();
  }
}

function fitHeight(el: HTMLTextAreaElement, mode: AutoGrowMode) {
  if (mode === 'direct') el.style.height = 'auto';
  const height = mode === 'mirror' ? measureMirror(el) : el.scrollHeight;
  const next = `${height}px`;
  if (el.style.height !== next) el.style.height = next;
}

const useAutoGrow = (value: string, mode: AutoGrowMode = 'direct') => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ref.current) fitHeight(ref.current, mode);
  }, [value, mode]);

  // 화면 폭이 바뀌면(회전·분할 화면) 같은 글도 줄바꿈 수가 달라지므로 높이를 다시 잰다.
  // 높이를 맞추는 것 자체도 크기 변화라 너비가 바뀐 경우에만 다시 잰다.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // clientWidth는 정수라 소수점 너비 변화를 놓치므로 콘텐츠 상자 너비(contentRect)로 비교한다
    let lastWidth: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width;
      if (width === undefined || width === lastWidth) return;
      const isFirst = lastWidth === undefined;
      lastWidth = width;
      // observe 직후의 첫 알림은 지금 너비를 기억만 한다(높이는 값 기준 effect가 이미 맞췄다)
      if (!isFirst) fitHeight(el, mode);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode]);

  return ref;
};

export default useAutoGrow;
