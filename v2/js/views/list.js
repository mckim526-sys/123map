// 재판 목록: 한 줄에 "누가 · 어떤 사건 · 최근 판단 · 다음 일정 · 어디까지" 를 훑어볼 수 있게
// 칼럼 머리 정렬 · 다음 일정(D-day) 칸 · '외 N건' 펼치기 · 검색어 강조 (2026-11-30, MBC 판 123journal에서 옮김)
const ListView = (() => {
  const PENDING = /미확인|확인 중|대조 중|해당 없음|미도달|예정/;
  const VERDICT = /징역|금고|벌금|무죄|유죄|공소기각|집행유예|선고유예|무기|사형|면소|기각|확정/; // 법원 판단만 (심리·공판 등 절차 제외)

  function summary(rec) {
    const stages = rec.stages || [];
    let latest = null;
    stages.forEach((s, i) => { if (VERDICT.test(s[0] || '') && !PENDING.test(s[0]) && !/예정/.test(s[2] || '')) latest = { n: i + 1, s }; });
    const next = stages.find(s => /예정/.test(s[2] || ''));
    return { prog: Progress.of(rec), latest, next };
  }

  function stageCell(prog) {
    const bars = [1, 2, 3].map(n => {
      const st = prog.stage === null ? '' : n < prog.stage ? 'is-done' : n === prog.stage ? (prog.phase === 'final' ? 'is-final' : 'is-current') : '';
      return `<i class="${st}"></i>`;
    }).join('');
    const label = prog.stage === null ? '확인 중'
      : `${stageName(prog.stage)} ${{ final: '확정', ongoing: '진행 중', decided: '선고' }[prog.phase] || ''}`;
    return `<span class="row__stage"><span class="mini-steps" aria-hidden="true">${bars}</span><span class="caption">${esc(label)}</span></span>`;
  }

  const ymdOf = t => (String(t || '').match(/\d{4}\.\d{2}\.\d{2}/) || [''])[0]; // 사건번호 등 부가 정보 제외
  const daysTo = ymd => { const [y, m, d] = todaySeoul().split('.').map(Number); const [a, b, c] = ymd.split('.').map(Number); return Math.round((new Date(a, b - 1, c) - new Date(y, m - 1, d)) / 864e5); };
  const ddText = n => n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`;
  // 판결 글자 색: 무죄·공소기각·면소(형량 없음) = 청록, 확정 = 남색, 그 밖의 형량 = 검정, 파기환송은 결론이 아니라 색 없음 (디자인 규칙의 의미색)
  const verdictKind = t => /파기|환송/.test(t) ? 'proc' : /무죄|공소기각|면소/.test(t) && !/징역|금고|벌금|유죄|무기|사형/.test(t) ? 'acquit' : /확정/.test(t) ? 'final' : 'guilty';

  // 다음 일정: 오늘(한국 시간) 이후 가장 가까운 '예정' 기일 (심급 칸 + 추가 일정 next)
  function nextIn(r, best = null) {
    const today = todaySeoul();
    const cand = [...(r.stages || []).map((s, i) => [s, stageName(i + 1)]), ...(r.next || []).map(n => [n, n[3] || '환송심'])];
    for (const [s, stage] of cand) {
      const d = ymdOf(s[2]);
      if (!d || d < today || !(/예정/.test(s[2] || '') || /예정/.test(s[0] || '') || d > today)) continue;
      const t = dropMemo(s[0] || '').replace(/\s*예정$/, '') || '기일';
      if (!best || d < best.ymd) best = { ymd: d, dd: daysTo(d), what: t.startsWith(stage) ? t : `${stage} ${t}`, rec: r }; // '환송심 환송심 첫 공판'처럼 겹치지 않게
    }
    return best;
  }
  // 여러 사건 중 가장 가까운 일정 (records: 그 사람의 사건 중 고른 특검 것)
  const nextOf = records => records.reduce((best, r) => nextIn(r, best), null);
  // 한 사건의 최근 판단 문구·날짜. 확정 문구에 형량이 없으면('상고 기각 · 원심 확정') 앞 심급 형량으로 '○○ 확정', 원래 문구는 아래 줄에
  function verdictOf(rec, latest) {
    const fin = latest ? finalVerdict(rec.stages || [], latest.n - 1) : null;
    const how = fin?.note ? `${latest.n === 3 && /^상고\s?기각/.test(fin.note) ? '대법원 ' : ''}${fin.note}` : '';
    return { text: latest ? (fin.note ? fin.main : `${stageName(latest.n)} ${fin.main}`) : '선고 전', when: [how, ymdOf(latest?.s[2])].filter(Boolean).join(' · ') };
  }
  const verdictCell = (latest, v) => `<span class="row__verdict ${latest ? '' : 'is-pending'}"><b class="${latest ? 'v-' + verdictKind(v.text) : ''}">${esc(v.text)}</b>${v.when ? `<span class="caption">${esc(v.when)}</span>` : ''}</span>`;
  const nextCell = nx => `<span class="row__next ${nx ? '' : 'is-none'}">${nx ? `<b><span class="dd ${nx.dd <= 7 ? 'is-soon' : ''}">${ddText(nx.dd)}</span> ${esc(nx.ymd.slice(5))}</b><span class="caption">${esc(nx.what)}</span>` : '<b>—</b><span class="caption">잡힌 일정 없음</span>'}</span>`;
  const expanded = new Set(); // '외 N건'을 펼친 사람 (정렬·필터를 바꿔도 유지)

  // 검색어 강조: 글자를 먼저 이스케이프한 뒤 맞는 부분만 <mark>로 (검색어도 이스케이프해서 비교)
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hl = (text, q) => { const t = esc(text); if (!q) return t; const k = esc(q); return t.replace(new RegExp(reEsc(k), 'g'), m => `<mark class="hit">${m}</mark>`); };

  // 줄의 사건: 대표 사건(내란 본류 → 첫 사건). 다음 일정순·최근 판단순으로 정렬하면 그 기준이 되는 사건을 줄의 사건으로 꺼내 보여 줌
  const latestYmd = r => { const sm = summary(r); return sm.latest ? ymdOf(sm.latest.s[2]) : ''; };
  const baseOf = records => records.find(r => r.family === 'main') || records[0];
  function repFor(records, pref = '') {
    const base = baseOf(records);
    if (pref === 'next') {
      const n0 = nextIn(base), n = nextOf(records);
      if (n && n.rec !== base && (!n0 || n.ymd < n0.ymd)) return { rec: n.rec, why: 'next' };
    }
    if (pref === 'recent') {
      const best = records.reduce((a, r) => (latestYmd(r) > latestYmd(a) ? r : a), base);
      if (best !== base) return { rec: best, why: 'recent' };
    }
    return { rec: base, why: '' };
  }
  const WHY = { next: '가장 가까운 일정의 사건', recent: '가장 최근 판단의 사건' };

  // records: 그 사람의 사건(고른 특검 것, 없으면 전체) · 검색에서 사건만 맞으면 그 사건 하나(caseMatch)
  function row(p, records, sel, { searchResult = false, caseMatch = false, q = '', pref = '' } = {}) {
    const { rec, why } = caseMatch ? { rec: records[0], why: '' } : repFor(records, pref);
    const on = sel?.id === p.id && (!caseMatch || sel.caseId === rec.id); // 선택한 사람의 행은 강조만 (내용은 바꾸지 않음)
    const { prog, latest } = summary(rec);
    const v = verdictOf(rec, latest);
    const sr = searchResult ? ' data-search-result' : '';
    const others = caseMatch ? [] : records.filter(r => r !== rec);
    // 펼친 사건 줄도 정렬 기준을 따름: 다음 일정순 = 가까운 일정 먼저, 최근 판단순 = 최근 판단 먼저 (값 없는 사건은 뒤)
    if (pref === 'next') others.sort((a, b) => (nextIn(a)?.ymd || '9999').localeCompare(nextIn(b)?.ymd || '9999'));
    if (pref === 'recent') others.sort((a, b) => latestYmd(b).localeCompare(latestYmd(a)));
    const open = expanded.has(p.id) && others.length > 0;
    const more = others.length ? `<button class="row__more" data-list-expand="${esc(p.id)}" aria-expanded="${open}" aria-controls="sub-${esc(p.id)}" aria-label="${esc(`${p.name}의 다른 사건 ${others.length}건 ${open ? '접기' : '펼치기'}`)}">외 ${others.length}건 ${open ? '▴' : '▾'}</button>` : '';
    const subRow = r => { const sm = summary(r); const on2 = on && sel?.caseId === r.id; return `
        <button class="row row--sub ${on2 ? 'is-selected' : ''}" data-id="${esc(p.id)}" data-case-link="${esc(r.id)}"${sr}${on2 ? ' aria-current="true"' : ''}>
          <span class="row__who row__sub-case"><b>${hl(r.label, q)}</b><span class="caption">${esc(r.agency)}</span></span>
          <span class="row__case"></span>
          ${verdictCell(sm.latest, verdictOf(r, sm.latest))}${nextCell(nextIn(r))}${stageCell(sm.prog)}
          <span class="row__go" aria-hidden="true">›</span>
        </button>`; };
    const titleHit = q && String(rec.title || '').includes(q) && !String(rec.label || '').includes(q);
    return `
      <div class="row-wrap ${open ? 'is-open' : ''}">
      <div class="row ${on ? 'is-selected' : ''}">
        <button class="row__hit" data-id="${esc(p.id)}" data-case-link="${esc(rec.id)}"${sr}${on ? ' aria-current="true"' : ''} aria-label="${esc(`${p.name} · ${rec.label} 재판 상세 보기`)}"></button>
        <span class="row__who">${avatar(p, 'ava--md')}<span class="row__name"><b>${hl(p.name, q)}</b><span class="caption">${hl(p.role, q)}</span></span></span>
        <span class="row__case"><b>${hl(rec.label, q)}${more}</b><span class="caption">${esc(rec.agency)}${titleHit ? ` · <span class="hit-note">${hl(rec.title, q)}</span>` : why ? ` · <span class="why-note">${WHY[why]}</span>` : ''}</span></span>
        ${verdictCell(latest, v)}${nextCell(nextIn(rec))}
        ${stageCell(prog)}
        <span class="row__go" aria-hidden="true">›</span>
      </div>
      ${open ? `<div class="row-sub" id="sub-${esc(p.id)}" role="group" aria-label="${esc(p.name)}의 다른 사건 ${others.length}건">${others.map(subRow).join('')}</div>` : ''}
      </div>`;
  }

  // 정렬: 칼럼 머리를 누름. 한 번 = 기본 방향, 두 번 = 반대 방향, 세 번 = 정렬 해제(수록순). 고른 정렬은 다시 그려도 유지
  // [키, 칼럼 이름, 기본 방향(1 오름 / -1 내림), 설명]
  const COLS = [
    ['name', '인물', 1, '이름순'],
    ['case', '사건', 1, '사건명순'],
    ['recent', '최근 판단', -1, '판단 날짜 최근순'],
    ['next', '다음 일정', 1, '다음 일정 가까운 순'],
    ['stage', '진행', -1, '진행 단계 높은 순'],
  ];
  let sortKey = '', sortDir = 1;
  const prefOf = () => (sortKey === 'next' || sortKey === 'recent' ? sortKey : '');
  // 값이 없는 줄(다음 일정 없음 · 선고 전)은 방향과 관계없이 늘 맨 아래
  function sorted(items) {
    if (!sortKey) return items;
    const pref = prefOf();
    const val = x => {
      const rec = x.caseMatch ? x.records[0] : repFor(x.records, pref).rec;
      if (sortKey === 'name') return x.person.name;
      if (sortKey === 'case') return rec.label;
      if (sortKey === 'recent') return latestYmd(rec) || null;
      if (sortKey === 'next') return nextIn(rec)?.ymd || null;
      const prog = Progress.of(rec);
      return prog.stage == null ? null : String(prog.stage * 2 + (prog.phase === 'final' ? 1 : 0));
    };
    const k = new Map(items.map(x => [x, val(x)]));
    return [...items].sort((a, b) => {
      const x = k.get(a), y = k.get(b);
      if (x == null || y == null) return (x == null) - (y == null);
      return sortDir * x.localeCompare(y, 'ko');
    });
  }
  function headHtml(searching) {
    const cell = ([key, label, , tip]) => {
      const on = sortKey === key;
      const sort = on ? (sortDir === 1 ? 'ascending' : 'descending') : 'none';
      const name = key === 'case' && !searching ? '대표 사건' : label;
      const extra = key === 'stage' ? ' <small>1심·2심·대법원</small>' : '';
      return `<span role="columnheader" aria-sort="${sort}"><button class="list-sort ${on ? 'is-on' : ''}" data-list-col="${key}" title="${esc(tip)}로 정렬 · 다시 누르면 반대로, 한 번 더 누르면 해제">${name}${extra}<i class="list-sort__arrow" aria-hidden="true">${on ? (sortDir === 1 ? '↑' : '↓') : '↕'}</i></button></span>`;
    };
    return `<div class="list-head" role="row">${COLS.map(cell).join('')}<span></span></div>`;
  }
  // 휴대폰: 칼럼 머리가 없으므로 같은 정렬을 고르는 상자
  const mobileSort = () => `<label class="list-sort-m"><span class="list-sort-m__label">정렬</span><select data-list-sort-m aria-label="재판 목록 정렬">
      <option value="">수록순</option>${COLS.map(([k, , d, tip]) => `<option value="${k}:${d}" ${sortKey === k && sortDir === d ? 'selected' : ''}>${tip}</option><option value="${k}:${-d}" ${sortKey === k && sortDir === -d ? 'selected' : ''}>${tip} (반대로)</option>`).join('')}
    </select></label>`;

  // 결과 요약 줄: 대표 사건의 최근 판단으로 나눈 인원 · 누르면 그 사람만 (다시 누르면 전체) (2026-11-29)
  //  · 서로 겹치지 않게 확정 → 선고 전 → 파기환송 → 무죄 → 유죄 순으로 하나에만 넣음 ('확정'은 유죄·무죄 확정 모두)
  // 칩 순서: 확정 → 유죄 → 무죄 → 파기환송 → 선고 전 (2026-11-29 사용자 요청)
  const OUTCOMES = [['final', '확정'], ['guilty', '유죄 선고'], ['acquit', '무죄 선고'], ['remand', '파기환송'], ['pending', '선고 전']];
  function outcomeOf(rec) {
    const { prog, latest } = summary(rec);
    const t = latest ? String(latest.s[0] || '') : '';
    if (prog.phase === 'final') return 'final';
    if (!latest) return 'pending';
    if (/파기/.test(t)) return 'remand';
    if (/무죄|공소기각|면소/.test(t) && !/유죄|징역|금고|벌금/.test(t)) return 'acquit';
    return 'guilty';
  }
  let outcome = '', lastArgs = [];
  const pane = $('#listPane');
  const again = () => render(...lastArgs);
  pane.addEventListener('click', e => {
    const x = e.target.closest('[data-list-expand]');
    if (x) { // 펼치기·접기: 다시 그려도 보던 위치 그대로
      const id = x.dataset.listExpand, keep = pane.scrollTop;
      expanded.has(id) ? expanded.delete(id) : expanded.add(id);
      again();
      pane.scrollTop = keep;
      pane.querySelector(`[data-list-expand="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    const col = e.target.closest('[data-list-col]');
    if (col) {
      const key = col.dataset.listCol, d = COLS.find(c => c[0] === key)[2];
      if (sortKey !== key) { sortKey = key; sortDir = d; } else if (sortDir === d) sortDir = -d; else { sortKey = ''; sortDir = 1; }
      again();
      pane.scrollTop = 0;
      pane.querySelector(`[data-list-col="${key}"]`)?.focus();
      return;
    }
    const b = e.target.closest('[data-outcome]');
    if (!b) return;
    outcome = outcome === b.dataset.outcome ? '' : b.dataset.outcome;
    again();
    $(`[data-outcome="${outcome || b.dataset.outcome}"]`, pane)?.focus();
  });
  pane.addEventListener('change', e => {
    if (!e.target.matches('[data-list-sort-m]')) return;
    const [k, d] = e.target.value.split(':');
    sortKey = k || ''; sortDir = +d || 1;
    again();
    pane.scrollTop = 0;
  });

  // 고른 특검의 사건 (없으면 그 사람의 모든 사건)
  const scope = (person, agency) => { const rs = agency === 'all' ? person.records : person.records.filter(r => r.agency === agency); return rs.length ? rs : person.records; };

  // sel: 선택한 인물 { id, caseId } 또는 null → 해당 행을 강조
  function render(list, agency = 'all', sel = null, search = null) {
    lastArgs = [list, agency, sel, search];
    const q = String(search?.query || '').trim();
    const searching = Boolean(q);
    const entries = searching ? [] : list.map(person => {
      const records = scope(person, agency);
      return { person, records, kind: outcomeOf(baseOf(records)) };
    });
    const count = k => entries.filter(x => x.kind === k).length;
    if (outcome && !count(outcome)) outcome = ''; // 특검을 바꿔 그 갈래가 비면 전체로
    const items = searching
      ? search.entries.flatMap(({ person, personMatch, records }) => personMatch
        ? [{ person, records, searchResult: true }]
        : records.map(rec => ({ person, records: [rec], searchResult: true, caseMatch: true })))
      : entries.filter(x => !outcome || x.kind === outcome);
    const pref = prefOf();
    const rows = sorted(items).map(x => row(x.person, x.records, sel, { searchResult: !!x.searchResult, caseMatch: !!x.caseMatch, q, pref }));
    const sum = searching || !entries.length ? '' : `<div class="list-sum" role="group" aria-label="최근 판단으로 거르기">
      ${OUTCOMES.filter(([k]) => count(k)).map(([k, label]) => `<button data-outcome="${k}" aria-pressed="${outcome === k}" class="${outcome === k ? 'is-active' : ''}">${label}<b>${count(k)}</b></button>`).join('')}
      ${outcome ? `<span class="list-sum__note">${count(outcome)}명 · 다시 누르면 전체 ${entries.length}명</span>` : ''}
    </div>`;
    // 표 머리는 위에 고정 (휴대폰은 표 머리 대신 정렬 상자)
    const head = rows.length ? headHtml(searching) + `<div class="list-sortbar">${mobileSort()}</div>` : '';
    pane.innerHTML = sum + head
      + (rows.length ? rows.join('') : '<p class="empty">검색 결과가 없습니다.</p>');
  }

  // row · toggle(펼치기) · nextOf(다음 일정) · scope: 지금 재판(now.js)이 같은 줄을 씀
  return { render, outcomeOf, row, scope, nextOf, toggle: id => (expanded.has(id) ? expanded.delete(id) : expanded.add(id)) };
})();
