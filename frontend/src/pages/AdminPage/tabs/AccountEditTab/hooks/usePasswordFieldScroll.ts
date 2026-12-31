import { useEffect, useRef } from 'react';
import { getInputFieldHelperId } from '@/components/common/InputField/getInputFieldHelperId';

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

      const helperId = getInputFieldHelperId(input.id);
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

      // Chrome에서 10.7px 요청이 11px 이동으로 반올림될 수 있다.
      // 상단 여유는 내리고 가려진 거리는 올려, 공간이 부족할 때 입력란을 우선 노출한다.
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
    // 오류 문구가 나타나거나 사라지면 안내 높이가 바뀌므로 다시 측정한다.
  }, [compact, isPasswordInvalid, isMismatch]);

  return { containerRef, actionsRef };
}
