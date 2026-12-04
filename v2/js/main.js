// 앱 상태 · 라우팅 · 이벤트 연결
//
// 주소(해시) 체계
//   #start · 빈 주소        처음 화면 clock.html(12·3 이후 흐른 시간 + 두 인물)로 보냄
//   #map                   전체 관계도
//   #person/<id>[/<case>]  인물 재판 상세
(() => {
  const S = { view: 'map', agency: 'all', query: '', selected: Model.ROOT_ID, caseId: '', detailOpen: false, intro: true, sheet: 'half', mobileMode: 'ego' };
  document.body.dataset.view = S.view; // 처음부터 보기 이름을 붙여 둠 (app.css가 보기별로 씀: 관계도에선 '연결된 인물' 숨김 등)
  // mobileMode: 모바일 관계도는 목록형('ego')만 씀 — '그래프로 보기' 전환은 2026-11-28 삭제
  const egoOn = () => S.view === 'map' && isMobile() && S.mobileMode === 'ego';
  // sheet: 모바일 상세 시트 높이 — 'half'(관계도가 위에 보임) / 'full'
  let graphSize = '';
  let detailOpener = null;
  let returningFromDetail = false;
  const searchInput = $('#searchInput');
  const detailPanel = $('#detail');

  // ── 필터 칩 생성 ──
  // 칩마다 인원 수 (그 특검 사건으로 재판받는 사람 · 한 사람이 여러 특검이면 각각 셈 · 2026-11-29)
  $('#agencyFilter').innerHTML = ['all', ...Model.agencies].map(a => {
    const name = a === 'all' ? '전체' : a;
    // 특검 칩 숫자 = 그 특검이 기소한 사람 (다른 기관 기소로 함께 수록한 사람은 빼고, 낭독기에는 함께 알림 · 2026-12-02)
    const c = a === 'all' ? null : Model.agencyCount(a);
    const n = c ? c.indicted : Model.people.length;
    //  · 숫자에서 뺀 사람이 있으면 이름을 대고 '목록에는 함께 나온다'고 알림 (칩은 33인데 목록은 34명이라 헷갈리지 않게 · 2026-12-04)
    const extra = c && c.others.length ? `${Model.othersPhrase(c.others)} 숫자에서 빼고 목록에는 함께 보여 줍니다` : '';
    const label = c ? `${name} 기소 ${n}명${extra ? `. ${extra}` : ''}` : `${name} ${n}명`;
    return `<button data-agency="${esc(a)}" aria-pressed="${a === 'all'}" class="${a === 'all' ? 'is-active' : ''}" aria-label="${esc(label)}"${extra ? ` title="${esc(`${name} 기소 ${n}명 · ${extra}`)}"` : ''}>${esc(name)}<small class="chips__n" aria-hidden="true">${n}</small></button>`;
  }).join('');
  $('[data-bind="total"]').textContent = Model.people.length;

  // ── 렌더링 ──
  function render() {
    const home = S.agency === 'all' && !S.detailOpen && !S.query;
    const ego = egoOn();
    const search = Model.search(S.agency, S.query);
    const mapResults = S.view === 'map' && !ego && search.query && !S.detailOpen;
    const showGraph = S.view === 'map' && !ego && !mapResults;
    document.body.classList.toggle('is-ego', ego);
    document.body.classList.toggle('has-query', !!S.query); // 모바일 관계도: 검색 중에만 '결과 N명' 머리 줄을 보임 (app.css)
    $('#mapPane').hidden = !showGraph;
    $('#egoPane').hidden = !ego;
    $('#listPane').hidden = S.view !== 'list' && !mapResults;
    // 관계도 높이를 바꾸는 범례·아래 영역 표시를 먼저 정함 → 그린 뒤 크기가 바뀌어 한 번 더 그리는 일이 없게
    $('#mapLegend').hidden = S.intro && home; // 오프닝에는 같은 재판 선이 없음
    // 모바일 오프닝은 범례가 숨겨지고 안내문도 모바일에서 숨겨 빈 띠가 남으므로 아래 영역 전체를 숨김
    $('#mapFoot').hidden = !showGraph || (S.intro && home && isMobile());
    // '○○ 중심' 줄도 관계도 높이에 영향 · 좌우 가지형(넓은 화면)은 가운데 인물 아래에 선택 해제가 있어 줄을 두지 않음
    $('#mapFocus').hidden = !(S.detailOpen && S.view === 'map' && !ego && !MapView.wantsBranch());
    // 이번에 그릴 때의 관계도 크기를 기록 → 같은 크기로 크기 감시가 또 그리지 않게
    const gEl = $('#graph'); // 모바일 확대·축소(transform)와 무관한 실제 크기
    graphSize = gEl.offsetWidth + 'x' + gEl.offsetHeight;
    if (home) S.selected = Model.ROOT_ID;
    const list = search.people;
    $('#resultCount').textContent = `${list.length}명`; // 타임라인이면 아래에서 일정 건수로 바꿈
    if (ego) EgoView.render(S, list, search);
    else if (showGraph) {
      if (S.intro && home) MapView.renderIntro();
      else MapView.render(S, S.detailOpen && search.query ? Model.filterPeople(S.agency, '') : list);
    }
    // 처음 화면(clock.html) 전환이 켠 '움직임 생략'(MAP_SKIP_ANIM)은 바로 이 그리기 한 번용 — 관계도가 아닌 보기였어도 남기지 않음
    window.MAP_SKIP_ANIM = false;
    const sel = S.detailOpen ? { id: S.selected, caseId: S.caseId } : null;
    ListView.render(list, S.agency, sel, search);
    // 사내판: 관계도 탭의 검색 결과(목록 모양)임을 맨 위에 밝힘 — '관계도 탭인데 재판 목록이 보이는' 것처럼 헷갈리지 않게
    if (mapResults) $('#listPane').insertAdjacentHTML('afterbegin', `<div class="map-search-note"><p><b>관계도 · ‘${esc(search.query)}’ 검색 결과 ${list.length}명</b><span>인물을 누르면 그 사람 중심의 관계도가 열립니다</span></p><button type="button" class="btn btn--secondary btn--sm" data-map-search-clear>검색 지우고 전체 관계도 보기</button></div>`);
    TimelineView.render(list, S.agency, sel, search);
    if (S.view === 'timeline') $('#resultCount').textContent = `${TimelineView.count()}건`;
    NightView.render();
    if (S.view === 'now') NowView.render(S.agency, S.query); // 지금 재판 (사내판 추가)
    if (S.view === 'night') $('#resultCount').textContent = `장소 ${NightView.count()}곳`;
    // 관계도: 실제로 그려진 인원 (좌우 가지형은 여러 사건에 걸친 사람이 상자마다 나오므로 한 번만 셈)
    if (showGraph) $('#resultCount').textContent = `${new Set($$('#nodeLayer .node').map(n => n.dataset.id || n.dataset.intro)).size}명`;
    if (mapResults || (S.view === 'list' && search.query)) {
      $('#mapContext').textContent = `‘${search.query}’ 검색 결과`;
    }
    // 목록·타임라인에서는 관계도 안내 대신 보기별 설명을 표시
    if (S.view === 'now') { $('#resultCount').textContent = `${Model.filterPeople(S.agency, '').length}명`; $('#mapContext').textContent = '다음 선고와 앞으로 7일 일정, 최근 판결을 먼저 봅니다 · 누르면 재판 상세가 열립니다'; }
    if (S.view === 'list' && !search.query) $('#mapContext').textContent = '인물마다 대표 사건의 최근 판단과 진행 단계를 보여 줍니다 · 누르면 재판 상세가 열립니다';
    if (S.view === 'timeline') $('#mapContext').textContent = '위 건수는 전체 기간 기준입니다. 달이나 날짜를 고르면 해당 일정이 아래에 표시됩니다.';
    if (S.view === 'night') $('#mapContext').textContent = '2024년 12월 3일 밤, 어디서 무슨 일이 있었나 · 장소를 누르면 그곳의 일과 이어지는 재판을 봅니다';
    $('#viewTitle').textContent = { now: '지금 재판은', map: '인물·사건 연결 지도', list: '재판 목록', timeline: '재판 타임라인', night: '그날 밤, 장소별로' }[S.view];
    syncSheetAccessibility();
  }

  // 목록·타임라인으로 넘어가면 선택한 인물이 보이는 위치로 스크롤
  function revealSelection() {
    if (!S.detailOpen) return;
    // 타임라인은 목록 보기일 때만 그 인물 일정으로 이동 (달력 보기는 그 사람 일정이 있는 달을 맨 위에 보여 줌)
    const pane = S.view === 'list' ? $('#listPane') : S.view === 'timeline' && TimelineView.mode() === 'list' ? $('#timelinePane') : null;
    if (!pane) return; // 관계도 보기에서는 스크롤할 목록이 없음
    const target = S.view === 'list' ? $('.row.is-selected', pane) : $('.tl-item.is-mine', pane); // 타임라인: 그 인물의 첫 일정
    if (!target) return;
    pane.scrollTop = target.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - pane.clientHeight / 3;
  }

  // 짧은 안내
  let toastT;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // 특검 필터 적용 — 상세가 열려 있으면 그 인물의 해당 특검 사건으로 바꾸고, 없으면 상세를 닫음
  function setAgencyChips() {
    $$('[data-agency]').forEach(v => {
      const on = v.dataset.agency === S.agency;
      v.classList.toggle('is-active', on);
      v.setAttribute('aria-pressed', on);
    });
  }
  function applyAgency(agency) {
    S.agency = agency;
    setAgencyChips();
    leaveIntro();
    if (S.query && S.detailOpen) {
      const person = Model.get(S.selected);
      const search = Model.search(agency, S.query);
      if (!search.recordsFor(person).some(record => record.id === S.caseId)) {
        S.selected = Model.agencyRoot(agency);
        return closeDetail(false);
      }
    }
    if (S.detailOpen) {
      const p = Model.get(S.selected);
      // 지금 보던 사건이 그 특검 사건이면 그대로, 아니면 그 특검의 첫 사건
      const rec = p.records.find(r => r.id === S.caseId && (agency === 'all' || r.agency === agency))
        || p.records.find(r => r.agency === agency);
      if (rec) {
        history.replaceState(history.state, '', `#person/${p.id}/${rec.id}`);
        return select(p.id, rec.id);
      }
      toast(`${p.name}에게는 ${agency} 사건이 없어 상세를 닫았습니다`);
      S.selected = Model.agencyRoot(agency);
      closeDetail();
    } else {
      S.selected = Model.agencyRoot(agency);
      render();
    }
    MapView.centerOnMobile(S.agency);
  }

  const VIEWS = Route.VIEWS;

  // ── 주소 ──
  // 시작 화면을 벗어나는 조작(필터·검색 등)은 주소를 #map 으로 바꿔 둠
  const leaveIntro = () => {
    S.intro = false;
    if (location.hash === '#start' || !location.hash) history.replaceState(null, '', '#map');
  };

  // 주소 해석은 route.js(Route) — tests/navigation.test.cjs가 같은 함수를 시험함
  const personRoute = hash => Route.person(hash, Model.people);

  // 현재 주소를 화면 상태로 반영
  function applyRoute() {
    returningFromDetail = false;
    const fromParent = window.ROUTE_FROM_PARENT; window.ROUTE_FROM_PARENT = false;
    const route = Route.plan(location.hash, Model.people, S.view, fromParent);
    const person = route.person;
    if (person) {
      if (route.view) setView(route.view);
      if (person.missingCase) {
        history.replaceState(history.state, '', `#person/${person.id}/${person.caseId}`);
        toast('요청한 사건을 찾지 못해 이 인물의 첫 재판을 표시합니다.');
      }
      // 바깥(처음 화면 사진·다가오는 선고 줄·공유 주소)에서 들어온 재판은 휴대폰 시트를 전체 높이로 → 첫 화면에 재판 내용이 보이게
      //  (처음 화면이 미리 그려 둔 상세가 반 높이로 열려 있어도 전체로)
      if (fromParent && isMobile()) S.openFull = true;
      // 바깥에서 새로 들어온 인물은 모바일 관계도 경로도 그 사람에서 새로 시작 (미리 그려 둔 다른 사람 경로가 앞에 붙지 않게)
      if (fromParent) EgoView.reset(person.id);
      return select(person.id, person.caseId);
    }
    if (route.home) { // 처음 화면은 clock (안에 들어가 있으면 관계도)
      if (window.top === window) return location.replace('../');
      history.replaceState(null, '', '#map');
    }
    if (route.view !== S.view) setView(route.view);
    if (route.unknown) { // 알 수 없는 주소는 전체 관계도
      history.replaceState(null, '', '#map');
      S.agency = 'all'; S.query = ''; searchInput.value = ''; detailOpener = null;
      setAgencyChips();
    }
    S.intro = false; // 두 인물 오프닝은 clock.html이 맡음
    const returnToOpener = S.detailOpen && detailOpener;
    hideDetail();
    render();
    MapView.centerOnMobile(S.agency);
    if (returnToOpener) restoreOpenerFocus();
  }

  // ── 상세 열기/닫기 ──
  function select(id, cid) {
    const p = Model.get(id);
    S.selected = p.id;
    const rec = p.records.find(r => r.id === cid) || p.records.find(r => r.agency === S.agency) || p.records[0];
    if (!rec) return;
    // 다른 특검의 사건을 고르면 관계도도 그 특검으로 넘어감(특검 필터가 '전체'가 아닐 때) → 그 사건 사람들이 관계도에 보이게
    if (S.agency !== 'all' && rec.agency !== S.agency) { S.agency = rec.agency; setAgencyChips(); }
    if ($('#compareDialog').open) $('#compareDialog').close();
    S.caseId = rec.id; S.detailOpen = true; S.intro = false;
    const opening = !document.body.classList.contains('has-detail');
    // 바깥에서 들어온 재판, 가로로 눕힌 휴대폰(높이 500 미만 — 반 높이면 위아래 모두 좁음)은 전체 높이. 그 밖에 처음 열 때는 반 높이
    // 사내판: 모바일은 처음 열 때부터 전체 높이 (반 높이면 상세가 화면 절반까지만 보였음) · 손잡이로 반 높이로 내릴 수 있음
    if (S.openFull || (opening && isMobile())) S.sheet = 'full';
    else if (opening) S.sheet = 'half';
    S.openFull = false;
    document.body.classList.add('has-detail');
    setSheet(S.sheet);
    DetailView.show(p, rec, S.agency);
    $$('.case-tabs [role="tab"]', detailPanel).forEach(tab => { tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1; });
    render();
    revealSelection();
    MapView.centerOnMobile(S.agency);
  }

  function open(id, cid, keyboard = false) {
    const p = Model.get(id);
    const previous = history.state?.detailReturn;
    const hash = location.hash;
    const detailReturn = previous ? { hash: previous.hash, depth: previous.depth + 1 }
      : VIEWS.includes(hash.slice(1)) ? { hash, depth: 1 } : null;
    history.pushState(detailReturn ? { detailReturn } : null, '', `#person/${p.id}${cid ? '/' + cid : ''}`);
    select(p.id, cid);
    if (keyboard) {
      const title = $('#detail .case-card__title');
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    }
  }

  function searchControls() {
    return $$('[data-search-result]').filter(button => button.getClientRects().length);
  }

  function restoreOpenerFocus() {
    const button = detailOpener && $$('[data-id]', $('.board')).find(control =>
      control.dataset.id === detailOpener.id && control.dataset.caseLink === detailOpener.caseId && control.getClientRects().length);
    (button || searchInput).focus();
  }

  function hideDetail() {
    S.detailOpen = false;
    document.body.classList.remove('has-detail', 'sheet-half', 'sheet-full');
    syncSheetAccessibility();
  }

  const fullSheet = () => S.detailOpen && S.sheet === 'full' && isMobile() && S.view !== 'night';
  function syncSheetAccessibility() {
    const modal = fullSheet();
    $('.board').inert = modal;
    $('#hero').inert = modal;
    $('#sheetBackdrop').hidden = !modal;
    if (modal) {
      detailPanel.setAttribute('role', 'dialog');
      detailPanel.setAttribute('aria-modal', 'true');
      detailPanel.setAttribute('aria-label', '재판 상세');
      if (!detailPanel.contains(document.activeElement) && !$('dialog[open]')) $('.sheet-handle', detailPanel)?.focus({ preventScroll: true });
    } else {
      for (const attr of ['role', 'aria-modal']) detailPanel.removeAttribute(attr); // 이름(aria-label '재판 상세')은 늘 둠 (index.html)
    }
  }

  // ── 모바일 상세 시트 ──
  // 반 높이: 위쪽에 관계도가 보이고 조작 가능(배경막 없음) / 전체: 배경막을 깔고 화면을 덮음
  function setSheet(state) {
    S.sheet = state;
    document.body.classList.toggle('sheet-half', state === 'half');
    document.body.classList.toggle('sheet-full', state === 'full');
    $('.sheet-handle')?.setAttribute('aria-expanded', state === 'full');
    syncSheetAccessibility();
  }

  // 손잡이(버튼): 탭·Enter·Space 모두 click 하나로 반/전체 전환
  // 손잡이·머리 막대를 끌면: 8px 이상 움직여 '끌기'로 판정된 뒤에만 포인터를 잡음 → 올리면 전체, 내리면 반 높이 → 더 내리면 닫힘
  // (누르자마자 포인터를 잡으면 손을 뗄 때 click이 손잡이에 가지 않아 탭이 무시되던 문제)
  (() => {
    const panel = $('#detail');
    let drag = null, suppressClick = false;
    panel.addEventListener('click', e => {
      if (!e.target.closest('[data-sheet-toggle]')) return;
      if (suppressClick) { suppressClick = false; return; } // 끌기 직후의 click은 무시
      setSheet(S.sheet === 'full' ? 'half' : 'full');
    });
    // 손가락은 touch 이벤트로 처리: 관계도가 iframe 안에 있어 브라우저가 끄는 동작을 화면 이동으로 가져가며 pointercancel을 보내기 때문
    // (touchmove에서 preventDefault로 화면 이동을 막아야 끝까지 따라옴). 마우스·펜은 pointer 이벤트로.
    const startAt = (target, y) => {
      if (!isMobile() || !S.detailOpen) return false;
      if (!target.closest('.detail__bar') || (target.closest('button') && !target.closest('.sheet-handle'))) return false;
      drag = { y, top: panel.getBoundingClientRect().top, moved: 0, active: false };
      return true;
    };
    const moveTo = y => {
      if (!drag) return false;
      drag.moved = y - drag.y;
      if (!drag.active) {
        if (Math.abs(drag.moved) < 8) return false;
        drag.active = true; // 여기서부터 끌기
        panel.classList.add('is-dragging');
      }
      panel.style.top = Math.max(48, Math.min(innerHeight - 96, drag.top + drag.moved)) + 'px';
      return true;
    };
    const finish = () => {
      if (!drag) return;
      const { moved, active } = drag;
      drag = null;
      if (!active) return; // 탭은 click이 처리
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 400);
      panel.classList.remove('is-dragging');
      panel.style.top = '';
      if (moved < -40) return setSheet('full');
      if (moved > 60) return S.sheet === 'full' ? setSheet('half') : closeDetail();
    };
    panel.addEventListener('touchstart', e => { if (e.touches.length === 1) startAt(e.target, e.touches[0].clientY); }, { passive: true });
    // 손잡이 막대에서 시작한 손가락은 처음 움직임부터 화면 이동을 막아야 함(첫 touchmove를 놓치면 브라우저가 가져감)
    panel.addEventListener('touchmove', e => { if (!drag) return; e.preventDefault(); moveTo(e.touches[0].clientY); }, { passive: false });
    panel.addEventListener('touchend', finish);
    panel.addEventListener('touchcancel', finish);
    panel.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button) return;
      if (startAt(e.target, e.clientY)) drag.id = e.pointerId;
    });
    panel.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || !drag || e.pointerId !== drag.id) return;
      const wasActive = drag.active;
      if (moveTo(e.clientY) && !wasActive) { try { panel.setPointerCapture(e.pointerId); } catch (_) {} }
    });
    const end = e => { if (e.pointerType !== 'touch' && drag && e.pointerId === drag.id) finish(); };
    panel.addEventListener('pointerup', end);
    panel.addEventListener('pointercancel', end);
  })()

  // 상세를 닫으면 지금 보기의 주소(#map · #list · #timeline · #night)로
  function closeDetail(restoreFocus = true) {
    const previous = history.state?.detailReturn;
    if (restoreFocus && previous && (previous.hash === '#' + S.view || (previous.hash === '#night' && S.view === 'map'))) {
      if (!returningFromDetail) { returningFromDetail = true; history.go(-previous.depth); }
      return;
    }
    hideDetail();
    history.replaceState(null, '', '#' + S.view);
    S.intro = false;
    render();
    MapView.centerOnMobile(S.agency);
    if (restoreFocus && detailOpener) restoreOpenerFocus();
  }

  // 사건 강조만 해제: 관계도 선은 모두 평소대로, 뱃지·사건 탭의 검정 표시도 끔 (상세 내용은 그대로)
  function clearCase() {
    MapView.clearCase();
    $$('.case-tabs .is-active').forEach(b => { b.classList.remove('is-active'); b.setAttribute('aria-selected', 'false'); });
  }

  // 관계선을 누르면 그 선이 뜻하는 사건의 재판 상세로 바로 (연결 창 없음). 선 앞쪽 사람의 그 사건 기록을 먼저
  function openLink(a, b) {
    const link = Model.linkCases(Model.get(a), Model.get(b), S.agency)[0];
    const hit = link?.records.find(x => x.person.id === a) || link?.records[0];
    return hit ? open(hit.person.id, hit.record.id) : open(a);
  }

  // 휴대폰 관계도(목록형)에서 중심 인물을 바꿈. 상세가 닫혀 있으면 기록을 하나 남김(주소는 그대로 #map)
  //  → 뒤로 가기를 누르면 처음 화면으로 나가지 않고 앞 사람 중심으로 돌아감 (popstate에서 경로 복원)
  function egoStep(change, withDetail) {
    const before = EgoView.trail();
    change();
    if (S.detailOpen && withDetail) return withDetail();
    const after = EgoView.trail();
    if (!S.detailOpen && before.join() !== after.join()) {
      history.replaceState({ ...(history.state || {}), ego: before }, '', location.hash);
      history.pushState({ ego: after }, '', location.hash);
    }
    render();
  }
  addEventListener('popstate', e => {
    const trail = e.state && e.state.ego;
    if (!trail || personRoute(location.hash) || !egoOn()) return;
    if (EgoView.trail().join() !== trail.join()) { EgoView.setTrail(trail); render(); }
  });

  // ── 클릭 위임 ──
  document.addEventListener('click', e => {
    const t = e.target;
    // 모바일 목록형 관계도
    const egoTab = t.closest('[data-ego-tab]');
    if (egoTab) { EgoView.setTab(egoTab.dataset.egoTab); return render(); }
    const egoMore = t.closest('[data-ego-more]');
    if (egoMore) { EgoView.expand(egoMore.dataset.egoMore); return render(); }
    const egoBack = t.closest('[data-ego-back]');
    if (egoBack) return egoStep(() => EgoView.back(+egoBack.dataset.egoBack), () => open(EgoView.center()));
    const egoReset = t.closest('[data-ego-reset]');
    if (egoReset) return egoStep(() => EgoView.reset(egoReset.dataset.egoReset));
    const egoTo = t.closest('[data-ego]');
    if (egoTo) {
      // 상세가 열려 있으면 상세도 따라감(왼쪽이 바뀌면 오른쪽이 따라감), 아니면 중심만 옮김
      return egoStep(() => EgoView.go(egoTo.dataset.ego), () => open(egoTo.dataset.ego));
    }
    if (t.closest('[data-map-search-clear]')) { searchInput.value = ''; return updateSearch(); }
    const goto = t.closest('[data-goto-view]'); // 지금 재판 안의 '모두 보기' → 그 보기 탭을 누른 것과 같게
    if (goto) return $(`button[data-view="${goto.dataset.gotoView}"]`)?.click();
    if (t.closest('[data-intro-skip]')) { history.pushState(null, '', '#map'); return applyRoute(); }
    if (t.closest('[data-close-detail]') || t.closest('#sheetBackdrop')) return closeDetail();
    const edge = t.closest('[data-edge]');
    if (edge) return openLink(edge.dataset.from, edge.dataset.to);
    // 두 번 누르면 취소: 이미 고른 사건(뱃지·탭)을 다시 누르면 사건 강조 해제
    if (t.closest('.group-tag.is-active[data-case-link], .case-tabs .is-active[data-case]')) return clearCase();
    const caseLink = t.closest('[data-case-link]');
    if (caseLink) {
      // 장면 주소는 뒤로 가기에 남기고 재판 상세는 관계도에서 엶
      if (S.view === 'night') setView('map');
      const fromSearch = S.query && caseLink.hasAttribute('data-search-result');
      if (!S.detailOpen || fromSearch) detailOpener = { id: caseLink.dataset.id, caseId: caseLink.dataset.caseLink };
      return open(caseLink.dataset.id, caseLink.dataset.caseLink, e.detail === 0);
    }
    const person = t.closest('[data-id]');
    // 두 번 누르면 취소: 관계도에서 지금 선택한 인물을 다시 누르면 선택 해제(상세 닫힘)
    if (person && S.detailOpen && person.dataset.id === S.selected && person.closest('#nodeLayer')) return closeDetail();
    if (person) {
      if (!S.detailOpen) detailOpener = { id: person.dataset.id };
      return open(person.dataset.id, '', e.detail === 0);
    }
    const tab = t.closest('[data-case]');
    if (tab) {
      // 같은 사람의 다른 사건(사건 칩·다가오는 일정)은 기록을 쌓지 않고 주소만 바꿈 → 뒤로 한 번이면 상세를 나감
      if (S.detailOpen) {
        history.replaceState(history.state, '', `#person/${S.selected}/${tab.dataset.case}`);
        select(S.selected, tab.dataset.case);
      } else open(S.selected, tab.dataset.case);
      if (e.detail === 0) $('.case-tabs [aria-selected="true"]', detailPanel)?.focus();
      return;
    }
    if (t.closest('[data-compare]')) {
      const p = Model.get(S.selected);
      DetailView.compare(p, p.records.find(r => r.id === S.caseId), S.agency);
    }
  });

  // 특검 필터
  $('#agencyFilter').addEventListener('click', e => {
    const b = e.target.closest('[data-agency]');
    // 사내판: 관계도에서 인물 상세를 연 채 '전체'를 누르면 상세를 닫고 관계도 처음 화면(대표 인물 중심)으로
    if (b && b.dataset.agency === 'all' && S.view === 'map' && S.detailOpen) {
      S.agency = 'all'; setAgencyChips();
      S.selected = Model.ROOT_ID;
      if (isMobile()) EgoView.reset(Model.ROOT_ID);
      return closeDetail(false);
    }
    if (b) applyAgency(b.dataset.agency);
  });

  // 검색 (입력 지연 120ms)
  let typing;
  function updateSearch() {
    clearTimeout(typing);
    const query = searchInput.value.trim();
    if (query === S.query) return;
    S.query = query;
    detailOpener = null;
    if (query) leaveIntro();
    if (S.detailOpen && query) {
      const search = Model.search(S.agency, query);
      const person = Model.get(S.selected);
      if ((S.view === 'map' && !egoOn()) || !search.recordsFor(person).some(record => record.id === S.caseId)) {
        return closeDetail(false);
      }
    }
    render();
  }

  function scheduleSearch(event) {
    clearTimeout(typing);
    if (!event.isComposing) typing = setTimeout(updateSearch, 120);
  }
  // 검색: 검색창은 머리글 '검색' 단추로 열고 닫음(데스크톱·휴대폰) (이 화면 #searchBtn, 처음 화면 clock.html 머리글은 '123map:search-toggle' 이벤트)
  //  · 열면 입력창에 초점 · 닫으면 검색어도 지움(숨은 검색어로 걸러진 채 남지 않게) · 검색어가 있으면 계속 보임(app.css)
  const searchShown = () => document.body.classList.contains('search-open') || !!S.query || !!searchInput.value.trim();
  function setSearchOpen(open) {
    document.body.classList.toggle('search-open', open);
    if (open && S.detailOpen && isMobile() && S.sheet === 'full') setSheet('half'); // 전체 시트면 검색창이 가려지므로 반 높이로
    if (!open && searchInput.value) { searchInput.value = ''; updateSearch(); }
    $('#searchBtn')?.setAttribute('aria-expanded', String(open));
    try { if (window.parent !== window) window.parent.dispatchEvent(new window.parent.CustomEvent('123map:search', { detail: open })); } catch (_) {}
    if (open) searchInput.focus();
  }
  const toggleSearch = () => setSearchOpen(!searchShown());
  // 사내판: 검색 단추로 연 검색창은 다른 곳을 누르면 닫힘. 검색어를 입력해 결과를 보는 중이면 닫지 않음(결과를 누를 수 있게 · 지우기는 ×나 Esc)
  const closeEmptySearch = () => { if (document.body.classList.contains('search-open') && !searchInput.value.trim()) setSearchOpen(false); };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.searchbox, #searchBtn')) closeEmptySearch(); });
  addEventListener('123map:search-close', closeEmptySearch); // 처음 화면 머리글(검색 단추 밖)을 눌렀을 때
  addEventListener('123map:search-toggle', toggleSearch);
  $('#searchBtn')?.addEventListener('click', toggleSearch);
  searchInput.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !searchShown()) return;
    e.preventDefault(); e.stopPropagation(); setSearchOpen(false);
  });
  searchInput.addEventListener('input', scheduleSearch);
  searchInput.addEventListener('compositionend', scheduleSearch);
  searchInput.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || !['ArrowDown', 'Enter'].includes(event.key)) return;
    updateSearch();
    if (!S.query) return;
    const first = searchControls()[0];
    if (!first) return;
    event.preventDefault();
    first.focus();
    if (event.key === 'Enter') first.click();
  });

  // 보기 전환 (페이지는 스크롤하지 않으므로 각 영역의 스크롤만 처음으로)
  // 보기 전환 · 주소: 관계도 #map, 그 밖의 보기 #list #timeline #night (인물 주소일 때는 주소를 그대로 둠)
  function setView(view) {
    S.view = VIEWS.includes(view) ? view : 'map';
    document.body.dataset.view = S.view; // 그날 밤은 특검 필터·카드 머리 없이 지도를 크게 (app.css)
    $$('button[data-view]').forEach(v => { const on = v.dataset.view === S.view; v.classList.toggle('is-active', on); v.setAttribute('aria-pressed', on); });
    $('#mapPane').hidden = S.view !== 'map' || egoOn();
    $('#nowPane').hidden = S.view !== 'now';
    $('#listPane').hidden = S.view !== 'list';
    $('#timelinePane').hidden = S.view !== 'timeline';
    $('#nightPane').hidden = S.view !== 'night';
  }
  $$('button[data-view]').forEach(b => b.addEventListener('click', () => {
    setView(b.dataset.view);
    if (S.view !== 'map') S.intro = false;
    if (S.view === 'night' && S.detailOpen) {
      hideDetail();
      history.pushState(null, '', '#night');
    } else if (!personRoute(location.hash)) history.replaceState(null, '', '#' + S.view);
    render();
    $('#listPane').scrollTop = 0; $('#timelinePane').scrollTop = 0; $('#nowPane').scrollTop = 0;
    if (S.view === 'timeline') TimelineView.focusCalendar(); // 타임라인 탭 → 달력 맨 위
    revealSelection();
  }));

  document.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab' && fullSheet() && !$('dialog[open]')) {
      const controls = $$('a[href],button,summary,[tabindex]', detailPanel)
        .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      const [first] = controls;
      const last = controls[controls.length - 1]; // .at()은 옛 아이폰 사파리(15.4 미만)에 없음
      const active = document.activeElement;
      if (first && (e.shiftKey ? active === first : active === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
    const caseTab = e.target.closest?.('.case-tabs [role="tab"]');
    if (caseTab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const tabs = $$('.case-tabs [role="tab"]', detailPanel);
      const at = tabs.indexOf(caseTab);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
        : (at + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      e.preventDefault();
      if (next !== at) tabs[next].click();
      return;
    }
    if (e.key === 'Escape' && S.detailOpen && !document.querySelector('dialog[open]')) closeDetail();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.edge !== undefined) {
      e.preventDefault(); openLink(e.target.dataset.from, e.target.dataset.to);
    }
  });

  addEventListener('hashchange', applyRoute);

  // 창 크기 등으로 관계도 크기가 실제로 바뀐 경우에만 다시 배치
  let resizeT;
  new ResizeObserver(() => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      const g = $('#graph'), key = g.offsetWidth + 'x' + g.offsetHeight;
      if (g.offsetWidth && g.offsetHeight && key !== graphSize) render();
    }, 80);
  }).observe($('#graph'));

  // 모바일 ↔ 데스크톱 폭이 바뀌면 관계도 방식(목록형/그래프)이 바뀌므로 다시 그림
  matchMedia('(max-width:760px)').addEventListener('change', () => { render(); MapView.centerOnMobile(S.agency); });

  Dialogs.init();
  window.ROUTE_FROM_PARENT = true; // 처음 주소는 늘 바깥(처음 화면·공유 주소)에서 온 것 → 재판 주소면 휴대폰 시트를 전체 높이로
  applyRoute();
  searchInput.disabled = false;
  window.TRIAL_MAP_READY = true;
  if (window.parent !== window) {
    try { window.parent.dispatchEvent(new CustomEvent('123map:ready', { detail: window })); } catch {}
  }
})();
