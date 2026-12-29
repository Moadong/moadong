// page.evaluate로 실행한다. 세로로 긴 폼이므로 가로축만 판정한다.
export function inspect() {
  if (
    document.compatMode !== 'CSS1Compat' ||
    document.scrollingElement !== document.documentElement
  ) {
    throw new Error('표준 모드 문서가 필요합니다.');
  }
  const root = document.scrollingElement;
  const origin = scrollX;
  const move = (left) => {
    window.scrollTo({ left, behavior: 'instant' });
    return scrollX;
  };
  // 문서 양 끝에서 실제로 이동할 수 있는 거리로 가로 넘침을 판정한다.
  const rightEdge = move(root.scrollWidth);
  const leftEdge = move(-root.scrollWidth);
  const distance = rightEdge - leftEdge;
  move(origin);

  const clipped = new Set();
  const main = document.querySelector('main');
  const range = document.createRange();
  for (const el of [main, ...main.querySelectorAll('*')]) {
    const style = getComputedStyle(el);
    // 접근성 전용 라벨과 자동 높이 측정용 복제본은 화면에 그려지지 않는다.
    if (
      !el.checkVisibility({
        visibilityProperty: true,
        opacityProperty: true,
      }) ||
      style.clipPath === 'inset(50%)'
    )
      continue;

    const name =
      el.getAttribute('name') || el.getAttribute('aria-label') || el.tagName;
    const check = (rect, parent) => {
      let left = 0;
      let right = visualViewport.width;
      for (let p = parent; p && p !== root; p = p.parentElement) {
        const css = getComputedStyle(p);
        if (css.overflowX === 'visible') continue;
        const box = p.getBoundingClientRect();
        left = Math.max(left, box.left + parseFloat(css.borderLeftWidth));
        right = Math.min(right, box.right - parseFloat(css.borderRightWidth));
      }
      if (rect.left < left || rect.right > right) clipped.add(name);
    };
    if (el.matches('button, textarea, input, img, svg, a')) {
      check(el.getBoundingClientRect(), el.parentElement);
    }
    // 한 줄 입력은 커서 이동으로 양 끝을 볼 수 있는지 키보드로 별도 검사한다.
    if (el.matches('textarea')) {
      if (el.scrollWidth > el.clientWidth) clipped.add(name);
      continue;
    }
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim())
        continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) check(rect, el);
    }
  }
  return {
    distance,
    clipped: [...clipped],
    viewport: visualViewport.width,
    // 375px의 200% 확대 시 표시 너비는 187.5px이므로 정수 너비는 진단에만 쓴다.
    width: root.clientWidth,
    scrollWidth: root.scrollWidth,
  };
}
