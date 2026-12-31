import { useEffect, useRef } from 'react';
import { AWARD_BUTTON_OVERLAP } from '../constants';
import {
  createViewportOrigin,
  getScrollTarget,
} from '../utils/introFieldGeometry';
import { createIntroScrollSchedule } from '../utils/introFieldScrollSchedule';

const MARGIN = 12;
const SCROLL_ROW = '[data-intro-scroll]';
const INTRO_FIELDS = [
  'textarea[name="introDescription"]',
  'textarea[name="activityDescription"]',
  'textarea[name="idealCandidate.content"]',
  'textarea[name="benefits"]',
].join(',');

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
    const origin = createViewportOrigin();

    const measure = () => {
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

      const fixedTop = origin.getBoundingClientRect().top;
      const visibleTop = (viewport?.offsetTop ?? 0) + fixedTop;
      const start = Math.max(
        header?.getBoundingClientRect().bottom ?? 0,
        visibleTop,
      );
      const end = Math.min(
        actions.getBoundingClientRect().top,
        visibleTop + (viewport?.height ?? window.innerHeight),
      );
      const box = control.getBoundingClientRect();
      return {
        geometry: [
          window.scrollY,
          viewport?.offsetTop ?? 0,
          viewport?.height ?? window.innerHeight,
          fixedTop,
          box.top,
          box.height,
          start,
          end,
        ],
        reveal: () => reveal(field, control, box, start, end),
      };
    };

    const reveal = (
      field: HTMLTextAreaElement | HTMLInputElement | HTMLButtonElement,
      control: HTMLElement,
      box: DOMRect,
      start: number,
      end: number,
    ) => {
      // 키보드 전환 중에는 표시 영역이 잠시 사라질 수 있어 안정화 후 판단한다.
      if (end <= start) return;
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

    const { schedule, onDrag, endDrag, reset } = createIntroScrollSchedule(
      container,
      viewport,
      measure,
    );
    // 지우기 버튼이 나타나거나 사라지면 이전 칸까지 높이가 다시 바뀐다.
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => schedule())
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
      reset();
      clearActiveRow();
      activeRow =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(SCROLL_ROW)
          : null;
      if (activeRow) observer?.observe(activeRow);
      schedule(event);
    };
    const touchOptions = { capture: true, passive: true };
    document.addEventListener('touchmove', onDrag, touchOptions);
    document.addEventListener('touchend', endDrag, touchOptions);
    document.addEventListener('touchcancel', endDrag, touchOptions);
    container.addEventListener('focusin', onFocus);
    container.addEventListener('focusout', clearActiveRow);
    container.addEventListener('input', schedule);
    // 문서에만 알리는 웹뷰와 textarea에 알리는 브라우저를 한 번의 캡처 구독으로 처리한다.
    document.addEventListener('selectionchange', schedule, true);
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('resize', schedule);
    return () => {
      reset();
      origin.remove();
      document.removeEventListener('touchmove', onDrag, true);
      document.removeEventListener('touchend', endDrag, true);
      document.removeEventListener('touchcancel', endDrag, true);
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
