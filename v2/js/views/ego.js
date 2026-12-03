// 모바일 관계도(목록형, 2026-11-14 모바일 시안 반영): 그래프 대신 "한 사람 + 바로 연결된 사람"을 사건 카드로 보여 줌.
//  · 인물 중심: 세로 가지형(2026-11-29 A안) — 중심 인물 사진에서 왼쪽 줄기가 내려가고 사건 카드마다 가지가 뻗음(데스크톱 좌우 가지형을 세로로).
//    카드 순서는 데스크톱과 같음: 대표 사건(내란 본류, 없으면 첫 기록) → 사람 많은 사건. 같은 재판은 실선, 별도 재판·단독·그 밖의 관계는 점선.
//    카드 안에 함께 재판받는 사람. 사람을 누르면 그 사람이 중심이 됨(지나온 경로 유지)
//  · 사건 중심: 특검별 사건 목록 → 펼치면 피고인과 각자의 최근 판단
// 선 대신 "같은 카드 안에 있다"가 곧 연결. 연결은 공모·유죄를 뜻하지 않음.
const EgoView = (() => {
  const pane = $('#egoPane');
  const shortLabel = t => String(t || '').split(' · ')[0];
  const PENDING = /미확인|확인 중|대조 중|해당 없음|미도달|예정/;
  const VERDICT = /징역|금고|벌금|무죄|유죄|공소기각|집행유예|선고유예|무기|사형|면소|기각|확정/;
  const PREVIEW = 10; // 카드에 처음 보이는 인원 (넘으면 "+N명 더") — 한 줄 5칸 × 2줄
  const STARTS = ['yoon', 'keon', 'kim', 'myung', 'park-jh'];

  let trail = [];          // 지나온 중심 인물 id
  let tab = 'person';      // 'person' | 'case'
  let lastAgency = 'all';
  const expanded = new Set(); // "+N명 더"를 펼친 카드
  const openCases = new Set(); // 사건 중심에서 펼친 사건

  const cur = () => trail[trail.length - 1];
  function go(id) {
    const at = trail.indexOf(id);
    trail = at >= 0 ? trail.slice(0, at + 1) : [...trail, id].slice(-8);
    expanded.clear();
    pane.scrollTop = 0;
  }
  function back(i) { trail = trail.slice(0, i + 1); expanded.clear(); pane.scrollTop = 0; }
  function reset(id) { trail = [id]; expanded.clear(); pane.scrollTop = 0; }
  const setTab = t => { tab = t; pane.scrollTop = 0; };

  // 최근 법원 판단 (재판 목록과 같은 기준)
  function latest(rec) {
    let out = null;
    (rec.stages || []).forEach((s, i) => { if (VERDICT.test(s[0] || '') && !PENDING.test(s[0]) && !/예정/.test(s[2] || '')) out = `${stageName(i + 1)} ${s[0]}`; });
    return out;
  }
  function steps(rec) {
    const p = Progress.of(rec);
    const bars = [1, 2, 3].map(n => {
      const st = p.stage === null ? '' : n < p.stage ? 'is-done' : n === p.stage ? (p.phase === 'final' ? 'is-final' : 'is-current') : '';
      return `<i class="${st}"></i>`;
    }).join('');
    return `<span class="mini-steps" aria-hidden="true">${bars}</span>`;
  }

  // ── 인물 중심 ──
  function clusters(S, center) {
    const pool = Model.filterPeople(S.agency, '');
    const inPool = new Set(pool.map(p => p.id));
    const recs = center.records.filter(r => S.agency === 'all' || r.agency === S.agency);
    const cases = recs.map(r => ({
      rec: r, label: shortLabel(r.label),
      people: [...Model.trialmates(center, r)].filter(id => inPool.has(id)).map(id => Model.get(id)),
      total: Model.trialmates(center, r).size, // 실제 공동피고인 수(검색·필터와 무관)
      sep: Model.separateTrial(center, r).filter(id => inPool.has(id)).map(id => Model.get(id)), // 같은 사건 · 별도 재판
    })); // 사건 순서는 데이터 순서 그대로 (본류가 먼저)
    const co = new Set(cases.flatMap(c => c.people.map(p => p.id)));
    cases.forEach(c => { c.sep = c.sep.filter(p => !co.has(p.id)); });
    const sepIds = new Set(cases.flatMap(c => c.sep.map(p => p.id)));
    const others = pool.filter(p => p.id !== center.id && !co.has(p.id) && !sepIds.has(p.id) && Model.linkLabel(center, p, S.agency))
      .map(p => ({ p, why: Model.linkLabel(center, p, S.agency) }));
    return { cases, others, total: co.size + sepIds.size + others.length };
  }

  function tile(p, why, sel, rel) {
    // 사건 카드의 사람 칸은 사진·이름만(직함은 길이가 제각각이라 잘려 보임 — 누르면 그 사람 머리에 나옴). '그 밖의 관계'만 관계 설명을 붙임
    // rel: 같은 재판이 아닌 사람(같은 사건 별도 재판 · 그 밖의 관계) → 테두리·이름을 옅게
    return `<button class="ego-tile${rel ? ' is-rel' : ''}${sel === p.id ? ' is-selected' : ''}" data-ego="${esc(p.id)}" aria-label="${esc(p.name)} 중심으로 보기">
      ${avatar(p, 'ego-tile__ava')}<b>${esc(p.name)}</b>${why ? `<span class="ego-tile__why">${esc(why)}</span>` : ''}</button>`;
  }
  function tiles(key, items, sel, rel = false) {
    const open = expanded.has(key) || items.length <= PREVIEW;
    const shown = open ? items : items.slice(0, PREVIEW - 1);
    const more = open ? '' : `<button class="ego-tile ego-tile--more" data-ego-more="${esc(key)}"><span class="ego-tile__ava">+${items.length - shown.length}</span><b>더 보기</b></button>`;
    return `<div class="ego-tiles">${shown.map(v => tile(v.p || v, v.why, sel, rel)).join('')}${more}</div>`;
  }

  function personView(S) {
    const center = Model.get(cur());
    const { cases, others, total } = clusters(S, center);
    const activeCase = S.detailOpen && S.selected === center.id ? S.caseId : '';
    const head = trail.length > 1
      ? `<nav class="ego-trail" aria-label="지나온 인물">${trail.map((id, i) => {
          const p = Model.get(id), last = i === trail.length - 1;
          return `${i ? '<i aria-hidden="true">›</i>' : ''}<button data-ego-back="${i}"${last ? ' aria-current="true"' : ''}>${esc(p.name)}</button>`;
        }).join('')}</nav>`
      : `<nav class="ego-trail ego-trail--start" aria-label="출발 인물"><span>출발</span>${STARTS.map(id => Model.get(id))
          .filter(p => S.agency === 'all' || p.agencies.includes(S.agency))
          .map(p => `<button data-ego-reset="${esc(p.id)}"${p.id === center.id ? ' aria-current="true"' : ''}>${esc(p.name)}</button>`).join('')}</nav>`;

    const sel = S.detailOpen ? S.selected : '';
    // 카드 순서: 대표 사건이 맨 위, 그다음 사람이 많은 사건 (데스크톱 좌우 가지형과 같은 기준)
    const repId = (center.records.find(r => r.family === 'main') || center.records[0] || {}).id;
    const size = c => c.people.length + c.sep.length;
    cases.sort((a, b) => (b.rec.id === repId) - (a.rec.id === repId) || size(b) - size(a));
    const card = c => {
      const r = c.rec, on = r.id === activeCase;
      // 머리의 '함께 N명'·'단독'이 곧 설명이라 '단독으로 재판받습니다' 같은 문장은 두지 않음
      const body = (c.people.length
        ? tiles(r.id, c.people.map(p => ({ p })), sel)
        : c.total ? `<p class="ego-solo">함께 재판받는 ${c.total}명은 지금 조건(검색·특검)에서 숨겨져 있습니다</p>` : '')
        + (c.sep.length ? `<p class="ego-sep">같은 사건 · 별도 재판</p>${tiles(r.id + '__sep', c.sep.map(p => ({ p })), sel, true)}` : '');
      return `<section class="ego-card${r.id === repId ? ' is-rep' : ''}${c.total ? '' : ' is-dashed'}${on ? ' is-active' : ''}">
        <button class="ego-card__head" data-id="${esc(center.id)}" data-case-link="${esc(r.id)}" aria-label="${esc(c.label)} 재판 상세 보기">
          <span><b>${esc(c.label)}</b><span class="caption">${esc(r.agency)} · ${esc(r.status)}</span></span>
          <span class="ego-card__n">${c.total ? `함께 ${c.total}명` : '단독'}</span><i aria-hidden="true">›</i>
        </button>${body}</section>`;
    };
    // 함께 재판받는 사람도, 같은 사건 별도 재판도 없는 사건은 '단독 재판' 카드 하나에 줄로 모음 (넓은 화면의 단독 재판 상자와 같은 규칙)
    //  · 자리는 그 가운데 첫 사건이 있던 곳 (대표 사건이 단독이면 맨 위 그대로)
    const isSolo = c => !c.total && !c.sep.length;
    const solo = cases.filter(isSolo), firstSolo = cases.findIndex(isSolo);
    const soloCard = `<section class="ego-card ego-card--solo is-dashed${solo.some(c => c.rec.id === repId) ? ' is-rep' : ''}">
        <p class="ego-card__label">단독 재판${solo.length > 1 ? ` <b>${solo.length}</b>` : ''}</p>
        ${solo.map(c => `<button class="ego-solo-row${c.rec.id === activeCase ? ' is-active' : ''}" data-id="${esc(center.id)}" data-case-link="${esc(c.rec.id)}" aria-label="${esc(c.label)} 재판 상세 보기">
          <span><b>${esc(c.label)}</b><span class="caption">${esc(c.rec.agency)} · ${esc(c.rec.status)}</span></span><i aria-hidden="true">›</i></button>`).join('')}
      </section>`;
    const otherCard = others.length ? `<section class="ego-card is-dashed">
        <div class="ego-card__head is-static"><span><b>그 밖의 관계</b><span class="caption">다른 사건·가족 관계 · 공모나 유죄를 뜻하지 않음</span></span><span class="ego-card__n">${others.length}명</span></div>
        ${tiles('__other', others, sel, true)}</section>` : '';

    // 세로 가지형: .ego-tree 안에서 중심 인물 사진(맨 위 왼쪽)부터 줄기가 내려가고, 카드마다 가지(::before)가 뻗음 — 선은 모두 CSS(app.css)
    return `${head}
      <div class="ego-tree">
        <section class="ego-center">
          ${avatar(center, 'ego-center__ava')}
          <div class="ego-center__txt"><b>${esc(center.name)}</b><span class="caption">${esc(center.role)}</span>
            <span class="caption">사건 ${center.records.length}건 · 연결 ${total}명</span></div>
          <button class="btn btn--sm btn--secondary" data-id="${esc(center.id)}">재판 상세</button>
        </section>
        ${cases.map((c, i) => isSolo(c) ? (i === firstSolo ? soloCard : '') : card(c)).join('')}${otherCard}
      </div>
      ${total ? `<div class="legend ego-legend">
          <span class="legend__row"><span class="legend__group">선</span>
            <span class="legend__item"><i class="legend__co"></i>같은 재판에서 함께 기소·재판</span>
            <span class="legend__item"><i class="legend__rel"></i>그 밖의 사건·가족 관계</span></span>
          <span class="legend__row"><span class="legend__group">사진 테두리</span>
            <span class="legend__item"><b class="legend__ring legend__ring--co" aria-hidden="true"></b>가운데 인물과 같은 재판</span>
            <span class="legend__item"><b class="legend__ring legend__ring--rel" aria-hidden="true"></b>같은 재판 아님 (별도 재판·가족 등)</span></span>
        </div><p class="ego-hint">상자는 같은 사건·기소 내용 또는 가족 관계로 묶은 것이며 공모나 유죄를 뜻하지 않습니다. 사건 제목을 누르면 재판 상세, 사람을 누르면 그 사람 중심으로 바뀝니다.</p>`
        : S.agency !== 'all' ? `<p class="ego-hint">${esc(S.agency)}에서는 연결된 사람이 없습니다</p>` : ''}`;
  }

  // ── 검색 결과 (인물 중심 탭) ──
  function caseRow(S, p, r, { searching = false, personMatch } = {}) {
    const on = S.detailOpen && S.selected === p.id && S.caseId === r.id;
    const caseLabel = r.label || r.title;
    const showCase = personMatch === false;
    const label = showCase ? caseLabel : p.name;
    const caption = showCase ? `${p.name} · ${r.agency}` : p.role;
    const v = latest(r);
    const result = personMatch ? esc(caseLabel) : `${steps(r)}<span>${esc(v || '선고 전')}</span>`;
    return `<button class="ego-row${on ? ' is-selected' : ''}" data-id="${esc(p.id)}" data-case-link="${esc(r.id)}"${searching ? ' data-search-result' : ''}${on ? ' aria-current="true"' : ''}>
      ${avatar(p, 'ava--md')}<span class="ego-row__who"><b>${esc(label)}</b><span class="caption">${esc(caption)}</span></span>
      <span class="ego-row__v${v || personMatch ? '' : ' is-pending'}">${result}</span></button>`;
  }
  function searchView(S, search) {
    if (!search.entries.length) return '<p class="empty">검색 결과가 없습니다.</p>';
    const rows = search.entries.map(({ person, personMatch, records }) => {
      const matches = personMatch ? [records.find(r => r.family === 'main') || records[0]] : records;
      return matches.map(r => caseRow(S, person, r, { searching: true, personMatch })).join('');
    }).join('');
    return `<section class="ego-card">${rows}</section>`;
  }

  // ── 사건 중심 ──
  const caseKey = r => r.agency + ':' + (r.family || r.id);
  function caseGroups(list, agencies, search) {
    const keys = new Set(list.flatMap(p => (search ? search.recordsFor(p) : p.records)
      .filter(r => agencies.includes(r.agency)).map(caseKey)));
    const map = new Map();
    Model.people.forEach(p => p.records.forEach(r => {
      const key = caseKey(r); // 같은 재판 = 같은 family 또는 같은 기록 id(명단 공유)
      if (!keys.has(key)) return;
      if (!map.has(key)) map.set(key, { key, agency: r.agency, label: shortLabel(r.label), rows: new Map() });
      map.get(key).rows.set(p.id, { p, r });
    }));
    return [...map.values()].map(g => ({ ...g, rows: [...g.rows.values()] }));
  }
  function caseView(S, groups, agencies, searching) {
    if (!groups.length) return '<p class="empty">검색 결과가 없습니다.</p>';
    return `<p class="ego-hint">사건 ${groups.length}건 · 펼치면 피고인별 최근 판단</p>` + agencies.map(a => {
      const gs = groups.filter(g => g.agency === a).sort((x, y) => y.rows.length - x.rows.length || x.label.localeCompare(y.label, 'ko'));
      if (!gs.length) return '';
      return `<h3 class="ego-agency">${esc(a)} <span>${gs.length}건</span></h3>` + gs.map(g => {
        const stack = g.rows.slice(0, 4).map(v => avatar(v.p, 'ava--sm')).join('');
        const rows = g.rows.map(({ p, r }) => caseRow(S, p, r, { searching })).join('');
        return `<details class="ego-case" data-case-key="${esc(g.key)}"${openCases.has(g.key) ? ' open' : ''}>
          <summary${searching ? ' data-search-result' : ''}><span class="ego-case__stack">${stack}</span><span class="ego-case__txt"><b>${esc(g.label)}</b><span class="caption">${g.rows.length === 1 ? '단독' : `피고인 ${g.rows.length}명`}</span></span><i aria-hidden="true">›</i></summary>
          <div class="ego-case__rows">${rows}</div></details>`;
      }).join('');
    }).join('');
  }

  function render(S, list, search = null) {
    // 중심 인물 맞추기: 특검이 바뀌어 중심 인물이 그 특검에 없으면 그 특검의 대표 인물로
    // 상세 주소로 바로 들어오면 그 사람에서 출발 (지나오지 않은 '윤석열 ›' 경로를 붙이지 않음)
    if (!trail.length) trail = [S.detailOpen ? S.selected : Model.agencyRoot(S.agency)];
    if (S.agency !== lastAgency) {
      lastAgency = S.agency;
      if (S.agency !== 'all' && !Model.get(cur()).agencies.includes(S.agency)) reset(Model.agencyRoot(S.agency));
    }
    // 목록·타임라인 등에서 인물을 고르면 그 사람이 중심
    if (S.detailOpen && cur() !== S.selected) go(S.selected);

    // 사내판: '사건 중심' 탭은 웹과 맞추려고 뺌 (사건별 피고인·최근 판단은 재판 목록 탭에서). 아래 사건 중심 코드는 남겨 둠
    tab = 'person';
    const focusTab = false;
    const seg = '' && `<div class="ego-seg segmented" role="tablist" aria-label="관계 보기 방식">
      <button id="ego-tab-person" role="tab" data-ego-tab="person" aria-controls="ego-tab-panel" class="${tab === 'person' ? 'is-active' : ''}" aria-selected="${tab === 'person'}" tabindex="${tab === 'person' ? 0 : -1}">인물 중심</button>
      <button id="ego-tab-case" role="tab" data-ego-tab="case" aria-controls="ego-tab-panel" class="${tab === 'case' ? 'is-active' : ''}" aria-selected="${tab === 'case'}" tabindex="${tab === 'case' ? 0 : -1}">사건 중심</button></div>`;
    const searching = Boolean(search?.query);
    const agencies = Model.agencies.filter(a => S.agency === 'all' || a === S.agency);
    const groups = tab === 'case' ? caseGroups(list, agencies, searching ? search : null) : [];
    const body = tab === 'case' ? caseView(S, groups, agencies, searching) : searching ? searchView(S, search) : personView(S);
    pane.innerHTML = seg + `<div id="ego-tab-panel" class="ego-body">${body}</div>`;
    if (focusTab) $(`#ego-tab-${tab}`, pane).focus({ preventScroll: true });

    const n = tab === 'case' ? groups.length : searching ? search.people.length : clusters(S, Model.get(cur())).total;
    $('#resultCount').textContent = tab === 'case' ? `${n}건` : `${n}명`;
    $('#mapContext').textContent = searching ? `‘${search.query}’ 검색 결과` : tab === 'case'
      ? '사건별로 함께 재판받는 사람과 각자의 최근 판단'
      : `${Model.get(cur()).name} 중심 · 사건마다 함께 재판받는 사람`;
  }

  pane.addEventListener('keydown', e => {
    const current = e.target.closest('[data-ego-tab]');
    if (!current || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 'person' : e.key === 'End' ? 'case' : tab === 'person' ? 'case' : 'person';
    if (next !== tab) $(`#ego-tab-${next}`, pane).click();
  });

  // 사건 중심: 펼침 상태 기억 (다시 그려도 유지)
  pane.addEventListener('toggle', e => {
    const d = e.target.closest?.('.ego-case');
    if (!d) return;
    d.open ? openCases.add(d.dataset.caseKey) : openCases.delete(d.dataset.caseKey);
  }, true);

  // 지나온 경로를 기록(history.state)에 남기고 되돌리기 — 뒤로 가기로 앞 사람 중심으로 (main.js)
  const getTrail = () => [...trail];
  const setTrail = t => { trail = [...t]; expanded.clear(); pane.scrollTop = 0; };
  return { render, go, back, reset, setTab, expand: k => expanded.add(k), center: cur, trail: getTrail, setTrail };
})();
