// page.evaluate에서 실행한다. 고정 높이 상자 밖으로 나온 글자도 줄별로 측정한다.
export function inspectErrors() {
  const root = document.querySelector('#storybook-root');
  const tolerance = 1; // clientWidth/Height는 정수이고 DOMRect는 소수점까지 반환한다.
  const visibility = { visibilityProperty: true, opacityProperty: true };
  const targets = [
    ...root.querySelectorAll(
      'label, input, textarea, button, output, [id$="-count"], [id$="-helper"]',
    ),
  ];
  return [
    ...root.querySelectorAll(
      'input[aria-invalid="true"], textarea[aria-invalid="true"]',
    ),
  ].map((input) => {
    const label =
      input.labels[0]?.innerText.trim() ||
      input.getAttribute('aria-label')?.trim() ||
      input.id;
    // 글자 수 등 다른 안내는 함께 연결할 수 있다.
    const helpers = (input.ariaDescribedByElements ?? []).filter((el) =>
      el.id.endsWith('-helper'),
    );
    const helper = helpers.find((el) => el.id === input.id + '-helper');
    if (!helper?.textContent.trim())
      throw new Error(label + ' 오류 설명 연결 누락');
    if (helpers.length > 1) throw new Error(label + ' 오류 설명 중복 연결');

    const range = document.createRange();
    range.selectNodeContents(helper);
    const rects = [...range.getClientRects()].filter(
      (r) => r.width && r.height,
    );
    const size = parseFloat(getComputedStyle(helper).fontSize);
    if (!rects.length || !helper.checkVisibility(visibility)) {
      return { label, size, lines: 0, errors: ['오류 문구 숨김'] };
    }
    const errors = new Set();
    // 조상까지 포함해 실제 표시 가능한 영역을 구한다. 잘려서 보이지 않는
    // 글자가 다음 라벨을 침범해도 겹침으로 중복 보고하지 않는다.
    const clip = {
      left: -Infinity,
      top: -Infinity,
      right: Infinity,
      bottom: Infinity,
    };
    for (let el = helper; el; el = el.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      if (['hidden', 'clip'].includes(overflowX)) {
        const left = box.left + el.clientLeft;
        clip.left = Math.max(clip.left, left);
        clip.right = Math.min(clip.right, left + el.clientWidth);
      }
      if (['hidden', 'clip'].includes(overflowY)) {
        const top = box.top + el.clientTop;
        clip.top = Math.max(clip.top, top);
        clip.bottom = Math.min(clip.bottom, top + el.clientHeight);
      }
    }
    const visible = rects.map((r) => {
      const left = Math.max(r.left, clip.left);
      const right = Math.min(r.right, clip.right);
      const top = Math.max(r.top, clip.top);
      const bottom = Math.min(r.bottom, clip.bottom);
      if (left - r.left > tolerance || r.right - right > tolerance)
        errors.add('가로 잘림');
      if (top - r.top > tolerance || r.bottom - bottom > tolerance)
        errors.add('세로 잘림');
      // 문서의 세로 스크롤은 허용한다.
      if (
        left < -tolerance ||
        right > document.documentElement.clientWidth + tolerance
      )
        errors.add('화면 가로 넘침');
      return { left, right, top, bottom };
    });
    for (const target of targets) {
      if (target === helper || !target.checkVisibility(visibility)) continue;
      const box = target.getBoundingClientRect();
      for (const r of visible) {
        const x = Math.min(r.right, box.right) - Math.max(r.left, box.left);
        const y = Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top);
        if (x > tolerance && y > tolerance) {
          errors.add(
            `겹침: ${target.innerText || target.tagName} (세로 ${y.toFixed(1)}px)`,
          );
        }
      }
    }
    return {
      label,
      size,
      lines: new Set(rects.map((r) => r.top)).size,
      errors: [...errors],
    };
  });
}
