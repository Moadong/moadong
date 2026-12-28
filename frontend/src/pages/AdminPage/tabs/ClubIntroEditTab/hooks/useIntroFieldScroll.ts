import { useEffect, useRef } from 'react';

const MARGIN = 12;
const INTRO_FIELDS = [
  'textarea[name="introDescription"]',
  'textarea[name="activityDescription"]',
  'textarea[name="idealCandidate.content"]',
  'textarea[name="benefits"]',
].join(',');

// textarea 내부 글자는 DOM 좌표가 없어 같은 폭과 서체로 줄바꿈을 재현한다.
function getEditingLine(field: HTMLTextAreaElement) {
  const style = getComputedStyle(field);
  const lineHeight = parseFloat(style.lineHeight);
  const index =
    field.selectionDirection === 'backward'
      ? field.selectionStart
      : field.selectionEnd;
  const mirror = document.createElement('div');
  Object.assign(mirror.style, {
    position: 'fixed',
    visibility: 'hidden',
    top: '0',
    left: '0',
    boxSizing: style.boxSizing,
    width: style.width,
    padding: style.padding,
    font: style.font,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    whiteSpace: style.whiteSpace,
    wordBreak: style.wordBreak,
    overflowWrap: style.overflowWrap,
    tabSize: style.tabSize,
  });
  const tail = document.createElement('span');
  // 뒤의 단어까지 포함해야 커서가 단어 중간에 있을 때도 같은 줄에 놓인다.
  tail.textContent = field.value.slice(index) || '\u200b';
  mirror.append(field.value.slice(0, index), tail);
  document.body.append(mirror);
  const rect = tail.getClientRects()[0];
  mirror.remove();
  if (!rect) return null;
  const top =
    field.getBoundingClientRect().top -
    field.scrollTop +
    rect.top +
    (rect.height - lineHeight) / 2;
  return { top, bottom: top + lineHeight };
}

export default function useIntroFieldScroll(enabled: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const actions = actionsRef.current;
    if (!enabled || !container || !actions) return;
    const fields = new Set(
      container.querySelectorAll<HTMLTextAreaElement>(INTRO_FIELDS),
    );
    // 제목이 줄바꿈되면 높이가 달라져 MobileContainer 직속 WebviewTopBar의 실제 경계를 사용한다.
    const header = container.querySelector(':scope > header');
    const viewport = window.visualViewport;
    let frame = 0;

    const reveal = () => {
      const field = document.activeElement;
      if (
        !(field instanceof HTMLTextAreaElement) ||
        !fields.has(field) ||
        !field.parentElement
      )
        return;

      const start = Math.max(
        header?.getBoundingClientRect().bottom ?? 0,
        viewport?.offsetTop ?? 0,
      );
      const end = Math.min(
        actions.getBoundingClientRect().top,
        viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
      );
      if (end <= start) return;
      // SemanticTextArea에서 textarea와 지우기 버튼을 함께 감싸는 Control까지 보여야 한다.
      const box = field.parentElement.getBoundingClientRect();
      const target = box.height <= end - start ? box : getEditingLine(field);
      if (!target) return;
      const { top, bottom } = target;
      // 한쪽에 여유를 두더라도 반대쪽 경계를 넘지 않도록 정수 픽셀 안에서 제한한다.
      const above = Math.floor(top - start);
      const below = Math.ceil(bottom - end);
      const margin = Math.min(MARGIN, Math.max(0, above - below));
      if (above < 0) window.scrollBy(0, above - margin);
      else if (below > 0) window.scrollBy(0, below + margin);
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reveal);
    };
    // 지우기 버튼이 나타나거나 사라지면 이전 칸까지 높이가 다시 바뀐다.
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(schedule)
        : null;
    fields.forEach((field) => observer?.observe(field));
    container.addEventListener('focusin', schedule);
    container.addEventListener('input', schedule);
    // 문서에만 알리는 웹뷰와 textarea에 알리는 브라우저를 한 번의 캡처 구독으로 처리한다.
    document.addEventListener('selectionchange', schedule, true);
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      container.removeEventListener('focusin', schedule);
      container.removeEventListener('input', schedule);
      document.removeEventListener('selectionchange', schedule, true);
      window.removeEventListener('resize', schedule);
      viewport?.removeEventListener('resize', schedule);
    };
  }, [enabled]);

  return { containerRef, actionsRef };
}
