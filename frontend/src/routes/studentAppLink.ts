export function studentAppLink(path: string) {
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\') ||
    path.startsWith('/login')
  ) {
    return 'moadongapp:///';
  }
  if (/^\/(clubDetail|club)\/[^/?#]+$/.test(path))
    return 'moadongapp://' + path;
  return 'moadongapp:///webview/internal?path=' + encodeURIComponent(path);
}

export function returnToStudentApp(
  state: string,
  result: { ticket: string } | { error: 'failed' | 'cancelled' },
) {
  const query = new URLSearchParams({ state, ...result });
  window.location.replace('moadongapp://auth?' + query);
}
