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
  const mirrorTop = mirror.getBoundingClientRect().top;
  mirror.remove();
  if (!rect) return null;
  const top =
    field.getBoundingClientRect().top -
    field.scrollTop +
    (rect.top - mirrorTop) +
    (rect.height - lineHeight) / 2;
  return { top, bottom: top + lineHeight };
}

export function getScrollTarget(
  field: HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement,
  box: DOMRect,
  availableHeight: number,
) {
  if (box.height <= availableHeight) return box;
  if (field instanceof HTMLTextAreaElement) return getEditingLine(field);
  return field.getBoundingClientRect();
}

// WKWebView에서 키보드가 올라오면 fixed 원점도 이동한다.
// DOMRect와 visualViewport의 좌표를 같은 프레임에서 맞춘다.
export function createViewportOrigin() {
  const origin = document.createElement('div');
  Object.assign(origin.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    visibility: 'hidden',
    width: '0',
    height: '0',
    pointerEvents: 'none',
  });
  document.body.append(origin);
  return origin;
}
