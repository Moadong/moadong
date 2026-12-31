export function fieldLimit(
  base: number,
  saved: string | null | undefined,
  draft: string | null | undefined,
) {
  const limit = Math.max(base, saved?.length ?? 0);
  const length = draft?.length ?? 0;
  // 축소 저장을 기다리는 사이 더 입력했을 수 있다. 이때도 선택 교체로 글이 유실되지 않게 한다.
  if (length > limit) {
    return {
      maxLength: length,
      showMaxChar: false,
      isError: true,
      helperText: `${length} / ${limit} · ${length - limit}자 줄여주세요.`,
    };
  }
  return { maxLength: limit, showMaxChar: true };
}
