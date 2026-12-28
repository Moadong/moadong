import { useEffect, useRef } from 'react';

const SCROLL_MARGIN = 12;

export default function usePasswordFieldScroll(
  compact: boolean,
  isPasswordInvalid: boolean,
  isMismatch: boolean,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const actions = actionsRef.current;
    if (!compact || !container || !actions) return;

    const viewport = window.visualViewport;
    const header = container.querySelector('header');
    let frame = 0;

    const revealField = () => {
      const input = document.activeElement;
      if (!(input instanceof HTMLInputElement) || !container.contains(input))
        return;

      const helperId = input.id + '-helper';
      const descriptions = input.getAttribute('aria-describedby')?.split(/\s+/);
      const helper = descriptions?.includes(helperId)
        ? document.getElementById(helperId)
        : null;
      const field = input.getBoundingClientRect();
      const bottom = helper
        ? helper.getBoundingClientRect().bottom
        : field.bottom;
      const topLimit = Math.max(
        header?.getBoundingClientRect().bottom ?? 0,
        viewport?.offsetTop ?? 0,
      );
      const bottomLimit = Math.min(
        actions.getBoundingClientRect().top,
        viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
      );

      // 공간이 부족하면 입력란이 상단 바 뒤로 밀리지 않게 한다.
      if (field.top < topLimit) {
        window.scrollBy(0, Math.floor(field.top - topLimit));
      } else if (bottom > bottomLimit) {
        const distance = Math.min(
          Math.ceil(bottom - bottomLimit + SCROLL_MARGIN),
          Math.floor(field.top - topLimit),
        );
        if (distance > 0) window.scrollBy(0, distance);
      }
    };

    // 브라우저의 기본 포커스 이동과 오류 문구 줄바꿈이 끝난 뒤 측정한다.
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(revealField);
    };
    container.addEventListener('focusin', schedule);
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('resize', schedule);
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener('focusin', schedule);
      window.removeEventListener('resize', schedule);
      viewport?.removeEventListener('resize', schedule);
    };
  }, [compact, isPasswordInvalid, isMismatch]);

  return { containerRef, actionsRef };
}
