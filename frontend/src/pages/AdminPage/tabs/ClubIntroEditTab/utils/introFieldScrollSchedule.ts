const MAX_SAMPLES = 10;
const STABLE_FRAMES = 2;

function getSelectionKey() {
  const field = document.activeElement;
  if (
    !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
  )
    return '';
  return [
    field.selectionStart,
    field.selectionEnd,
    field.selectionDirection,
  ].join('/');
}

export function createIntroScrollSchedule(
  container: HTMLElement,
  viewport: VisualViewport | null,
  measure: () => { geometry: number[]; reveal: () => void } | undefined,
) {
  let frame = 0;
  let last: number[] = [];
  let stable = 0;
  let samples = 0;
  let browsing = false;
  let dragging = false;
  let previousSelectionKey = '';
  let viewHeight = viewport?.height;
  let viewWidth = viewport?.width;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = [];
    stable = 0;
    samples = 0;
  }

  function check() {
    frame = 0;
    const current = measure();
    if (!current) return reset();
    if (viewport) {
      // 키보드 전환 중에는 연속 두 번 좌표가 안정될 때까지 기다리되 무한 대기하지 않는다.
      const same = current.geometry.every(
        (v, i) => Math.abs(v - last[i]) < 0.5,
      );
      stable = same ? stable + 1 : 0;
      last = current.geometry;
      samples++;
      if (stable < STABLE_FRAMES && samples < MAX_SAMPLES) {
        frame = requestAnimationFrame(check);
        return;
      }
    }
    reset();
    current.reveal();
  }

  function onDrag() {
    if (!container.contains(document.activeElement)) return;
    dragging = true;
    if (browsing) return;
    browsing = true;
    reset();
  }

  function endDrag() {
    if (dragging) previousSelectionKey = getSelectionKey();
    dragging = false;
  }

  function schedule(event?: Event) {
    // WKWebView는 드래그 중 표시 크기가 그대로여도 resize를 보낸다.
    if (
      viewport &&
      event?.currentTarget === viewport &&
      event.type === 'resize'
    ) {
      if (viewport.width === viewWidth && viewport.height === viewHeight)
        return;
      viewHeight = viewport.height;
      viewWidth = viewport.width;
    }
    // 관성 이동 중에는 새 편집 의도가 확인될 때까지 커서로 돌아가지 않는다.
    if (browsing) {
      const moved =
        !dragging &&
        event?.type === 'selectionchange' &&
        getSelectionKey() !== previousSelectionKey;
      if (!moved && event?.type !== 'input' && event?.type !== 'focusin')
        return;
      browsing = false;
      dragging = false;
    }
    if (!frame) frame = requestAnimationFrame(check);
  }
  return { schedule, onDrag, endDrag, reset };
}
