// 첫 pageshow는 초기 조회와 겹치므로 뒤로 가기 캐시에서 복원될 때만 처리한다.
export function subscribeRunnerResume(onResume: () => void) {
  const resume = (event: Event) => {
    if (event.type === 'pageshow' && !(event as PageTransitionEvent).persisted)
      return;
    if (document.visibilityState === 'hidden') return;
    onResume();
  };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('focus', resume);
  window.addEventListener('pageshow', resume);
  return () => {
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('focus', resume);
    window.removeEventListener('pageshow', resume);
  };
}
