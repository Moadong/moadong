// 동아리 목록 조회와 수정 팝업 열기

function openEditWindow(clubId) {
  window.open('/dev/edit.html?clubId=' + encodeURIComponent(clubId), 'clubEdit', 'width=620,height=700,scrollbars=yes');
}

let allClubs = [];
let currentPage = 1;
let clubQuery = '';

function getVisibleClubs() {
  const query = clubQuery.trim().toLowerCase();
  if (!query) return allClubs;
  return allClubs.filter((c) => [c.name, c.id, c.userId].some((v) => (v || '').toLowerCase().includes(query)));
}

function renderClubs() {
  const clubs = getVisibleClubs();
  renderClubTableRows(clubs, currentPage);
  renderPagination(clubs.length);
}

function setClubTableMessage(message) {
  const tbody = document.querySelector('#clubList tbody');
  tbody.innerHTML = '';
  const td = tbody.appendChild(document.createElement('tr')).appendChild(document.createElement('td'));
  td.colSpan = 5;
  td.className = 'table-empty';
  td.textContent = message;
}

function renderClubTableRows(clubs, page) {
  const start = (page - 1) * PAGE_SIZE;
  const slice = clubs.slice(start, start + PAGE_SIZE);
  const tbody = document.querySelector('#clubList tbody');
  tbody.innerHTML = '';
  if (!slice.length) {
    setClubTableMessage(clubQuery.trim() ? '검색 결과가 없어요.' : '동아리가 없어요.');
    return;
  }
  slice.forEach(c => {
    const tr = document.createElement('tr');
    tr.tabIndex = 0;
    tr.onkeydown = (event) => {
      if (event.key === 'Enter' && event.target === tr) openEditWindow(c.id);
    };
    const idCell = document.createElement('td');
    idCell.className = 'id-cell copy-id-cell';
    idCell.title = c.id || '';
    const idWrap = document.createElement('span');
    idWrap.className = 'copy-id-wrap';
    const idText = document.createElement('span');
    idText.className = 'copy-id-text';
    idText.textContent = truncateId(c.id || '');
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'copy-icon-btn';
    copyBtn.textContent = '⧉';
    copyBtn.title = 'ID 복사';
    copyBtn.setAttribute('aria-label', '동아리 ID 복사');
    copyBtn.onclick = (e) => { e.stopPropagation(); copyTextToClipboard(c.id || '', 'ID 복사됨'); };
    idWrap.appendChild(idText);
    idWrap.appendChild(copyBtn);
    idCell.appendChild(idWrap);
    tr.appendChild(idCell);
    tr.appendChild(document.createElement('td')).textContent = c.name || '';
    tr.appendChild(document.createElement('td')).textContent = c.userId || '';
    const available = c.state === 'AVAILABLE';
    const pending = !available && c.initialPublishPending === true;
    const stateTag = tr.appendChild(document.createElement('td')).appendChild(document.createElement('span'));
    stateTag.className = 'tag ' + (available ? 'tag-mint' : 'tag-gray');
    stateTag.textContent = available ? '활성화' : pending ? '최초 공개 대기' : '비활성화';
    const btnCell = tr.appendChild(document.createElement('td'));
    btnCell.className = 'btn-cell';
    function addStateButton(next, label) {
      const button = btnCell.appendChild(document.createElement('button'));
      button.type = 'button';
      if (next === 'UNAVAILABLE') button.className = 'btn-danger';
      button.textContent = label;
      button.dataset.clubId = c.id || '';
      button.onclick = (event) => {
        event.stopPropagation();
        setClubState(c, next, btnCell);
      };
    }
    if (available) {
      addStateButton('UNAVAILABLE', '비활성화');
    } else {
      addStateButton('AVAILABLE', '활성화');
      if (pending) addStateButton('UNAVAILABLE', '자동 공개 해제');
    }
    tr.onclick = () => openEditWindow(c.id);
    tbody.appendChild(tr);
  });
}

async function setClubState(club, next, btnCell) {
  const turningOff = next === 'UNAVAILABLE';
  const cancelPending = turningOff && club.initialPublishPending === true;
  const action = cancelPending ? '자동 공개 해제' : turningOff ? '비활성화' : '활성화';
  const confirmed = await confirmDialog({
    title: cancelPending
      ? (club.name || club.id) + ' 동아리의 자동 공개를 해제할까요?'
      : (club.name || club.id) + ' 동아리를 ' + action + '할까요?',
    message: turningOff
      ? '운영자가 다시 활성화할 때까지 동아리 정보를 저장해도 검색 결과에 표시되지 않아요.'
      : '이 동아리가 검색 결과에 표시돼요.',
    confirmLabel: action,
    danger: turningOff
  });
  if (!confirmed) return;
  const buttons = btnCell.querySelectorAll('button');
  buttons.forEach((button) => { button.disabled = true; });
  try {
    const res = await fetch(API_BASE + '/api/admin/club/' + encodeURIComponent(club.id) + '/state', {
      method: 'PUT',
      headers: headers(),
      body: JSON.stringify({ state: next })
    });
    const data = await readJsonOrEmpty(res);
    if (!res.ok) {
      showToast(data.message || ('상태 변경 실패 (HTTP ' + res.status + ')'), 'error');
      return;
    }
    club.state = next;
    club.initialPublishPending = false;
    showToast(cancelPending ? '자동 공개를 해제했어요' : action + '했어요', 'success');
    renderClubs();
    // 다시 그리면 누른 버튼이 사라지므로 같은 동아리의 새 버튼으로 초점을 옮긴다.
    const nextButton = [...document.querySelectorAll('#clubList button[data-club-id]')]
      .find((b) => b.dataset.clubId === club.id);
    if (nextButton) nextButton.focus();
  } catch (e) {
    showToast(e.message || '요청 실패', 'error');
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function renderPagination(total) {
  const wrap = document.getElementById('clubPagination');
  if (total <= PAGE_SIZE) {
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    return;
  }
  wrap.classList.remove('hidden');
  const totalPages = Math.ceil(total / PAGE_SIZE);
  let html = '<span>총 ' + total + '개</span>';
  if (currentPage > 1) html += '<button type="button" id="clubPrev">이전</button>';
  html += '<span> ' + currentPage + ' / ' + totalPages + ' </span>';
  if (currentPage < totalPages) html += '<button type="button" id="clubNext">다음</button>';
  wrap.innerHTML = html;
  const prev = document.getElementById('clubPrev');
  const next = document.getElementById('clubNext');
  if (prev) prev.onclick = () => { currentPage--; renderClubs(); };
  if (next) next.onclick = () => { currentPage++; renderClubs(); };
}

function loadClubsIfVisible() {
  const section = document.getElementById('club');
  if (section && !section.classList.contains('hidden')) {
    document.getElementById('btnLoadClubs').click();
  }
}

document.getElementById('btnLoadClubs').onclick = async () => {
  const tbody = document.querySelector('#clubList tbody');
  const banner = document.getElementById('clubBanner');
  const loading = document.getElementById('clubListLoading');
  banner.classList.add('hidden');
  banner.className = 'banner hidden';
  loading.classList.remove('hidden');
  tbody.innerHTML = '';
  try {
    const res = await fetch(API_BASE + '/api/admin/clubs', { headers: headers() });
    if (res.status === 403) {
      banner.textContent = '개발자 계정으로 로그인하세요.';
      banner.className = 'banner warn';
      banner.classList.remove('hidden');
      setClubTableMessage('목록을 불러올 수 없어요.');
      return;
    }
    const data = await readJsonOrEmpty(res);
    if (!res.ok) {
      // 오류를 빈 목록으로 보여주면 요청 실패와 동아리 없음을 구분할 수 없다.
      banner.textContent = data.message || ('요청 실패 (HTTP ' + res.status + ')');
      banner.className = 'banner error';
      setClubTableMessage('목록을 불러올 수 없어요.');
      return;
    }
    allClubs = data.data?.clubs || [];
    currentPage = 1;
    renderClubs();
  } catch (e) {
    banner.textContent = '요청 실패: ' + (e.message || '');
    banner.className = 'banner error';
    banner.classList.remove('hidden');
    setClubTableMessage(e.message || '오류');
  } finally {
    loading.classList.add('hidden');
  }
};

document.getElementById('clubSearch').addEventListener('input', (event) => {
  clubQuery = event.target.value;
  currentPage = 1;
  renderClubs();
});
