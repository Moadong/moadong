export function subscribeRunnerResume(onResume: () => void) {
  const resume = (event: Event) => {
    // 마운트 시 날짜 확인과 랭킹 조회가 실행되므로 pageshow는 뒤로 가기 캐시 복원 때만 처리한다.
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
