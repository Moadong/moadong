// 통계 Backfill 실행

document.getElementById('btnStatisticsBackfill').onclick = async () => {
  const from = document.getElementById('statisticsBackfillFrom').value;
  const to = document.getElementById('statisticsBackfillTo').value;
  const btn = document.getElementById('btnStatisticsBackfill');
  if (!from || !to) {
    setMessageBox('statisticsBackfillResult', false, '시작일과 종료일을 모두 입력하세요.');
    return;
  }
  btn.disabled = true;
  btn.textContent = '처리 중...';
  try {
    const query = '?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to);
    const res = await fetch(API_BASE + '/api/admin/statistics/mixpanel/backfill' + query, {
      method: 'POST',
      headers: headers()
    });
    const response = await readJsonOrEmpty(res);
    if (res.status === 403) {
      setMessageBox('statisticsBackfillResult', false, '개발자 계정으로 로그인하세요.');
      return;
    }
    if (!res.ok) {
      setMessageBox('statisticsBackfillResult', false, response.message || 'Backfill 실패 (HTTP ' + res.status + ')');
      return;
    }
    const data = response.data || {};
    const detail = '조회 ' + (data.fetchedEvents ?? 0)
      + '건, 처리 ' + (data.processedEvents ?? 0)
      + '건, 중복 ' + (data.duplicatedEvents ?? 0)
      + '건, 스킵 ' + (data.skippedEvents ?? 0) + '건';
    setMessageBox('statisticsBackfillResult', true, detail);
    showToast('통계 Backfill 완료', 'success');
  } catch (e) {
    setMessageBox('statisticsBackfillResult', false, e.message || 'Backfill 요청 실패');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Backfill 실행';
  }
};
