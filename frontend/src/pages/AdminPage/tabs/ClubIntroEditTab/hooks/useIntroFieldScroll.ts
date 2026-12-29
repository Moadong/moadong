import { useEffect, useRef } from 'react';
import { AWARD_BUTTON_OVERLAP } from '../constants';

const MARGIN = 12;
const SCROLL_ROW = '[data-intro-scroll]';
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

function getScrollTarget(
  field: HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement,
  box: DOMRect,
  availableHeight: number,
) {
  if (box.height <= availableHeight) return box;
  if (field instanceof HTMLTextAreaElement) return getEditingLine(field);
  return field.getBoundingClientRect();
}

export default function useIntroFieldScroll(enabled: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);
  const floatingRef = useRef<HTMLButtonElement>(null);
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
        !(
          field instanceof HTMLTextAreaElement ||
          field instanceof HTMLInputElement ||
          (field instanceof HTMLButtonElement && field.closest(SCROLL_ROW))
        ) ||
        !container.contains(field)
      )
        return;

      // FAQ와 수상 행은 마운트 후에도 추가된다. 라벨 유무와 무관하게 지정된 행만 찾는다.
      const control =
        field instanceof HTMLTextAreaElement && fields.has(field)
          ? field.parentElement
          : field.closest<HTMLElement>(SCROLL_ROW);
      if (!control) return;

      const start = Math.max(
        header?.getBoundingClientRect().bottom ?? 0,
        viewport?.offsetTop ?? 0,
      );
      let end = Math.min(
        actions.getBoundingClientRect().top,
        viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
      );
      if (end <= start) return;
      const box = control.getBoundingClientRect();
      const floating = floatingRef.current?.getBoundingClientRect();
      if (floating) {
        const overlapsFloating =
          box.left < floating.right && floating.left < box.right;
        // 지우기 버튼(22px)으로 이동해도 입력 한 줄(22.4px)을 기준으로 여백을 유지한다.
        const input =
          field instanceof HTMLButtonElement
            ? (control.querySelector('input') ?? field)
            : field;
        const fitsAboveFloating =
          floating.top - start >= input.getBoundingClientRect().height;
        // 한 줄도 위에 놓을 수 없으면 입력과 지우기 버튼이 플로팅 버튼 왼쪽에 오도록 한다.
        if (overlapsFloating && !fitsAboveFloating) {
          control.style.setProperty(
            AWARD_BUTTON_OVERLAP,
            Math.ceil(box.right - floating.left) + 'px',
          );
        } else {
          control.style.removeProperty(AWARD_BUTTON_OVERLAP);
          if (overlapsFloating) end = Math.min(end, floating.top);
        }
      }
      const target = getScrollTarget(field, box, end - start);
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
    let activeRow: HTMLElement | null = null;
    const clearActiveRow = () => {
      if (!activeRow) return;
      observer?.unobserve(activeRow);
      activeRow.style.removeProperty(AWARD_BUTTON_OVERLAP);
      activeRow = null;
    };
    const onFocus = (event: FocusEvent) => {
      clearActiveRow();
      activeRow =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(SCROLL_ROW)
          : null;
      if (activeRow) observer?.observe(activeRow);
      schedule();
    };
    container.addEventListener('focusin', onFocus);
    container.addEventListener('focusout', clearActiveRow);
    container.addEventListener('input', schedule);
    // 문서에만 알리는 웹뷰와 textarea에 알리는 브라우저를 한 번의 캡처 구독으로 처리한다.
    document.addEventListener('selectionchange', schedule, true);
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearActiveRow();
      observer?.disconnect();
      container.removeEventListener('focusin', onFocus);
      container.removeEventListener('focusout', clearActiveRow);
      container.removeEventListener('input', schedule);
      document.removeEventListener('selectionchange', schedule, true);
      window.removeEventListener('resize', schedule);
      viewport?.removeEventListener('resize', schedule);
    };
  }, [enabled]);

  return { containerRef, actionsRef, floatingRef };
}
