// 재판 목록: 한 줄에 "누가 · 어떤 사건 · 최근 판단 · 다음 일정 · 어디까지" 를 훑어볼 수 있게
// 사내판 추가(2026-12): 다음 일정 칸 · 칼럼 머리 정렬 · '외 N건' 펼치기 · 정렬 기준 사건으로 줄 바꾸기 (기자님 결과 요약 줄·검색은 그대로)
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
  // 판결 글자 색: 무죄·공소기각·면소(형량 없음) = 청록, 확정 = 남색, 파기환송은 결론이 아니라 색 없음
  const verdictKind = t => /파기|환송/.test(t) ? 'proc' : /무죄|공소기각|면소/.test(t) && !/징역|금고|벌금|유죄|무기|사형/.test(t) ? 'acquit' : /확정/.test(t) ? 'final' : 'guilty';

  // 사건 하나의 다음 일정 (심급 칸 + 추가 일정 next): 오늘 이후 가장 가까운 기일
  function nextIn(r, best = null) {
    const today = todaySeoul();
    const cand = [...(r.stages || []).map((s, i) => [s, stageName(i + 1)]), ...(r.next || []).map(n => [n, n[3] || '환송심'])];
    for (const [s, stage] of cand) {
      const d = ymdOf(s[2]);
      if (!d || d < today || !(/예정/.test(s[2] || '') || /예정/.test(s[0] || '') || d > today)) continue;
      if (!best || d < best.ymd) best = { ymd: d, dd: daysTo(d), what: `${stage} ${dropMemo(s[0] || '').replace(/\s*예정$/, '') || '기일'}`, rec: r };
    }
    return best;
  }
  const nextOfRecords = records => records.reduce((b, r) => nextIn(r, b), null);
  function nextOf(p, agency = 'all') { return nextOfRecords(p.records.filter(r => agency === 'all' || r.agency === agency)); }
  function verdictOf(rec, latest) {
    const fin = latest ? finalVerdict(rec.stages || [], latest.n - 1) : null;
    const how = fin?.note ? `${latest.n === 3 && /^상고\s?기각/.test(fin.note) ? '대법원 ' : ''}${fin.note}` : '';
    return { text: latest ? (fin.note ? fin.main : `${stageName(latest.n)} ${fin.main}`) : '선고 전', when: [how, ymdOf(latest?.s[2])].filter(Boolean).join(' · ') };
  }
  const verdictCell = (latest, v) => `<span class="row__verdict ${latest ? '' : 'is-pending'}"><b class="${latest ? 'v-' + verdictKind(v.text) : ''}">${esc(v.text)}</b>${v.when ? `<span class="caption">${esc(v.when)}</span>` : ''}</span>`;
  // 사내판(2026-12-01 시안): '최근 판단'과 '진행'을 한 칸으로 — '1심 징역 18년 / 2심 진행 중'처럼 심급을 차례로
  const shortResult = t => { const x = dropMemo(String(t || '')).split(' · ')[0].trim(); return x.length > 16 ? x.slice(0, 15) + '…' : x; };
  function progCell(rec, prog, latest, v) {
    const st = rec.stages || [];
    const parts = [];
    if (prog.stage !== null) for (let n = 1; n <= Math.min(prog.stage, 3); n++) {
      const s = st[n - 1] || [];
      const res = String(s[0] || ''), dated = String(s[2] || '');
      const ruled = VERDICT.test(res) && !PENDING.test(res) && !/예정/.test(dated);
      const cur = n === prog.stage;
      let txt = ruled ? shortResult(res) : cur ? ({ ongoing: '진행 중', decided: '선고', final: '확정' }[prog.phase] || '진행 중') : '';
      if (!txt) continue;
      const fin = cur && prog.phase === 'final' && ruled && !/확정/.test(txt);
      const kind = ruled ? verdictKind(res) : 'now';
      parts.push(`<span class="pg pg--${kind}${cur ? ' is-cur' : ''}" title="${esc(stageName(n) + ' ' + res)}"><em>${esc(stageName(n))}</em> ${esc(txt)}${fin ? ' <small>확정</small>' : ''}</span>`);
    }
    const line = parts.length ? parts.map((x, k) => k < parts.length - 1 ? x.replace(/<\/span>$/, '<i class="pg-sep" aria-hidden="true"> /</i></span>') : x).join('') : `<span class="pg pg--now">${prog.stage === null ? '확인 중' : '선고 전'}</span>`;
    const bars = [1, 2, 3].map(n => `<i class="${prog.stage === null ? '' : n < prog.stage ? 'is-done' : n === prog.stage ? (prog.phase === 'final' ? 'is-final' : 'is-current') : ''}"></i>`).join('');
    return `<span class="row__verdict row__prog"><b>${line}</b><span class="caption"><span class="mini-steps" aria-hidden="true">${bars}</span>${esc(v.when || '')}</span></span>`;
  }
  const nextCell = nx => `<span class="row__next ${nx ? '' : 'is-none'}">${nx ? `<b><span class="dd ${nx.dd <= 7 ? 'is-soon' : ''}">${ddText(nx.dd)}</span> ${esc(nx.ymd.slice(5))}</b><span class="caption">${esc(nx.what)}</span>` : '<b>—</b><span class="caption">잡힌 일정 없음</span>'}</span>`;
  const latestYmd = r => { const sm = summary(r); return sm.latest ? ymdOf(sm.latest.s[2]) : ''; };
  const expanded = new Set(); // '외 N건'을 펼친 사람 (정렬·거르기를 바꿔도 유지)

  // 줄의 사건: 대표 사건 → (다음 일정순 정렬) 일정이 가장 가까운 사건 / (최근 판단순 정렬) 판단이 가장 최근인 사건
  // 줄의 칸(사건 · 최근 판단 · 다음 일정 · 진행)은 모두 이 사건 하나 기준
  function pickRec(records, pref) {
    const base = records.find(r => r.family === 'main') || records[0];
    if (pref === 'next') { const n0 = nextIn(base), n = nextOfRecords(records); if (n && (!n0 || n.ymd < n0.ymd)) return { rec: n.rec, why: 'next' }; }
    if (pref === 'recent') { const best = records.reduce((a, r) => (latestYmd(r) > latestYmd(a) ? r : a), base); if (best.id !== base.id) return { rec: best, why: 'recent' }; }
    return { rec: base, why: '' };
  }

  function row(p, records, sel, { searchResult = false, caseMatch = false, pref = '' } = {}) {
    // 대표 사건: 선택한 특검의 사건 → 내란 본류 → 첫 사건 (정렬 기준이 있으면 그 사건)
    const { rec, why } = caseMatch ? { rec: records[0], why: '' } : pickRec(records, pref);
    const on = sel?.id === p.id && (!caseMatch || sel.caseId === rec.id);
    const { prog, latest } = summary(rec);
    const v = verdictOf(rec, latest);
    const others = caseMatch ? [] : p.records.filter(r => r.id !== rec.id && records.includes(r));
    if (pref === 'next') others.sort((a, b) => (nextIn(a)?.ymd || '9999').localeCompare(nextIn(b)?.ymd || '9999'));
    if (pref === 'recent') others.sort((a, b) => latestYmd(b).localeCompare(latestYmd(a)));
    const open = expanded.has(p.id) && others.length > 0;
    const more = others.length ? `<button class="row__more" data-list-expand="${esc(p.id)}" aria-expanded="${open}" aria-controls="sub-${esc(p.id)}">외 ${others.length}건 ${open ? '▴' : '▾'}</button>` : '';
    const subRow = r => { const sm = summary(r); const vv = verdictOf(r, sm.latest); const me = sel?.id === p.id && sel.caseId === r.id; return `
        <button class="row row--sub ${me ? 'is-selected' : ''}" data-id="${esc(p.id)}" data-case-link="${esc(r.id)}"${me ? ' aria-current="true"' : ''}>
          <span class="row__who row__sub-case"><b>${esc(r.label)}</b><span class="caption">${esc(r.agency)}${r.indictedBy ? ` · ${esc(r.indictedBy)} 기소` : ''}</span></span>
          <span class="row__case"></span>
          ${progCell(r, sm.prog, sm.latest, vv)}${nextCell(nextIn(r))}
          <span class="row__go" aria-hidden="true">›</span>
        </button>`; };
    // 줄 전체를 덮는 버튼(.row__hit) 위에 칸을 얹고, '외 N건' 버튼만 위에서 받음 (버튼 안에 버튼을 넣지 않으려고)
    return `
      <div class="row-wrap ${open ? 'is-open' : ''}">
      <div class="row ${on ? 'is-selected' : ''}">
        <button class="row__hit" data-id="${esc(p.id)}" data-case-link="${esc(rec.id)}"${searchResult ? ' data-search-result' : ''}${on ? ' aria-current="true"' : ''} aria-label="${esc(`${p.name} · ${rec.label} 재판 상세 보기`)}"></button>
        <span class="row__who">${avatar(p, 'ava--md')}<span class="row__name"><b>${esc(p.name)}</b><span class="caption">${esc(p.role)}</span></span></span>
        <span class="row__case"><b title="${esc(rec.label)}"><span class="row__case-t">${esc(rec.label)}</span></b><span class="caption row__case-c"><span class="row__case-a">${esc(rec.agency)}${rec.indictedBy ? ` · ${esc(rec.indictedBy)} 기소` : ''}${why ? ` · <span class="why-note">${why === 'next' ? '가장 가까운 일정의 사건' : '가장 최근 판단의 사건'}</span>` : ''}</span>${more}</span></span>
        ${progCell(rec, prog, latest, v)}${nextCell(nextIn(rec))}
        <span class="row__go" aria-hidden="true">›</span>
      </div>
      ${open ? `<div class="row-sub" id="sub-${esc(p.id)}" role="group" aria-label="${esc(p.name)}의 다른 사건 ${others.length}건">${others.map(subRow).join('')}</div>` : ''}
      </div>`;
  }

  // 결과 요약 줄: 결과별로 그 결과인 사건이 하나라도 있는 사람 수 · 누르면 그 사람들의 그 결과 사건만 (다시 누르면 전체)
  //  · 2026-12-02부터 사건 단위(사내판과 같게) — 한 사람이 여러 칸에 들어갈 수 있어 칩을 더하면 전체 인원보다 많음
  //  · 사건 하나의 결과는 확정 → 선고 전 → 파기환송 → 무죄 → 유죄 순으로 하나만 ('확정'은 유죄·무죄 확정 모두)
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
  const repOf = records => records.find(r => r.family === 'main') || records[0];
  // 결과 칩의 사람 수 · 재판 건수(2026-12-03 사용자 요청 — 사람 수 옆에 재판 건수도)
  //  · 재판 한 건 = 같은 family(공동피고인 묶음, 법원 사건번호·재판부 기준), family가 없으면 기록 id(공동피고인이 같은 id를 씀)
  //  · 그 결과를 받은 피고인이 있는 재판을 그 칸에 셈 — 피고인마다 결과가 다른 재판(예: 내란 본류 유죄·무죄)은 여러 칸에 들어감
  //  · 단 '확정'은 피고인 전원이 확정된 재판만(2026-12-03 사용자 확인 — 전날 집계 '확정 22건'과 같은 기준). 일부만 확정이면
  //    아직 확정되지 않은 피고인의 결과 칸에만 셈(예: 매관매직 — 이봉관 등 확정, 김건희 등 상고심 → '유죄 선고')
  const trialKey = rec => rec.family || rec.id;
  function tally(entries) {
    const people = {}, kindsOf = new Map();
    for (const { records, kinds } of entries) {
      new Set(kinds).forEach(k => { people[k] = (people[k] || 0) + 1; });
      records.forEach((r, i) => { const key = trialKey(r); if (!kindsOf.has(key)) kindsOf.set(key, new Set()); kindsOf.get(key).add(kinds[i]); });
    }
    const trials = {};
    kindsOf.forEach(ks => {
      if (ks.size > 1) ks.delete('final');
      ks.forEach(k => { trials[k] = (trials[k] || 0) + 1; });
    });
    return { people: k => people[k] || 0, trials: k => trials[k] || 0, totalTrials: kindsOf.size };
  }

  // 정렬: 칼럼 머리를 누름. 한 번 = 기본 방향, 두 번 = 반대, 세 번 = 해제(수록순). 값이 없는 줄은 늘 맨 아래
  const COLS = [['name', '인물', 1, '이름순'], ['case', '사건', 1, '사건명순'], ['recent', '판결 · 진행', -1, '판단 날짜 최근순'], ['next', '다음 일정', 1, '다음 일정 가까운 순']]; // 사내판 시안: '진행' 칸은 '판결 · 진행'에 합침
  let sortKey = '', sortDir = 1;
  const prefOf = () => (sortKey === 'next' || sortKey === 'recent' ? sortKey : '');
  function sorted(entries) {
    if (!sortKey) return entries;
    const pref = prefOf();
    const val = x => {
      const { rec } = pickRec(x.records, pref);
      if (sortKey === 'name') return x.person.name;
      if (sortKey === 'case') return rec.label;
      if (sortKey === 'recent') return latestYmd(rec) || null;
      if (sortKey === 'next') return nextIn(rec)?.ymd || null;
      const pg = Progress.of(rec); return pg.stage == null ? null : String(pg.stage * 2 + (pg.phase === 'final' ? 1 : 0));
    };
    const k = new Map(entries.map(x => [x.person.id, val(x)]));
    return [...entries].sort((a, b) => { const p = k.get(a.person.id), q = k.get(b.person.id); if (p == null || q == null) return (p == null) - (q == null); return sortDir * p.localeCompare(q, 'ko'); });
  }
  function headHtml(searching) {
    const cell = ([key, label, , tip]) => {
      const on = sortKey === key, dir = on ? sortDir : 0;
      const shown = key === 'case' && searching ? '사건' : label;
      return `<span aria-sort="${on ? (dir === 1 ? 'ascending' : 'descending') : 'none'}"><button class="list-sort ${on ? 'is-on' : ''}" data-list-col="${key}" title="${esc(tip)}로 정렬 · 다시 누르면 반대로, 한 번 더 누르면 해제">${shown}${key === 'stage' ? ' <small>1심·2심·대법원</small>' : ''}<i class="list-sort__arrow" aria-hidden="true">${on ? (dir === 1 ? '↑' : '↓') : '↕'}</i></button></span>`;
    };
    return `<div class="list-head" role="row">${COLS.map(cell).join('')}<span></span></div>`;
  }
  // 좁은 화면(칼럼 머리 없음): 같은 정렬을 고르는 상자
  const mobileSort = () => `<label class="list-sort-m"><select data-list-sort-m aria-label="재판 목록 정렬"><option value="">수록순</option>${COLS.map(([k, , d, tip]) => `<option value="${k}:${d}" ${sortKey === k && sortDir === d ? 'selected' : ''}>${tip}</option><option value="${k}:${-d}" ${sortKey === k && sortDir === -d ? 'selected' : ''}>${tip} (반대로)</option>`).join('')}</select></label>`;

  let outcome = '', lastArgs = [];
  const rerender = (keep = false) => { const pane = $('#listPane'), top = pane.scrollTop; render(...lastArgs); pane.scrollTop = keep ? top : 0; };
  $('#listPane').addEventListener('click', e => {
    const x = e.target.closest('[data-list-expand]');
    if (x) { const id = x.dataset.listExpand; expanded.has(id) ? expanded.delete(id) : expanded.add(id); rerender(true); $(`#listPane [data-list-expand="${CSS.escape(id)}"]`)?.focus(); return; }
    const col = e.target.closest('[data-list-col]');
    if (col) {
      const key = col.dataset.listCol, d = COLS.find(c => c[0] === key)[2];
      if (sortKey !== key) { sortKey = key; sortDir = d; } else if (sortDir === d) sortDir = -d; else { sortKey = ''; sortDir = 1; }
      rerender(); $(`#listPane [data-list-col="${key}"]`)?.focus(); return;
    }
    const b = e.target.closest('[data-outcome]');
    if (!b) return;
    outcome = outcome === b.dataset.outcome ? '' : b.dataset.outcome;
    render(...lastArgs);
    $(`[data-outcome="${outcome || b.dataset.outcome}"]`, $('#listPane'))?.focus();
  });
  $('#listPane').addEventListener('change', e => {
    if (!e.target.matches('[data-list-sort-m]')) return;
    const [k, d] = e.target.value.split(':'); sortKey = k || ''; sortDir = +d || 1; rerender();
  });

  // sel: 선택한 인물 { id, caseId } 또는 null → 해당 행을 강조
  function render(list, agency = 'all', sel = null, search = null) {
    lastArgs = [list, agency, sel, search];
    const searching = Boolean(search?.query);
    const entries = searching ? [] : list.map(person => {
      const records = agency === 'all' ? person.records : person.records.filter(r => r.agency === agency);
      const use = records.length ? records : person.records;
      // 결과 거르기는 사건 단위(2026-12-02, 사내판과 같게) — 한 사람의 사건마다 결과를 매겨, 고른 결과의 사건만 그 사람 줄에 보임
      // (전: 대표 사건 하나의 결과로 사람을 거르고 다른 사건은 결과와 상관없이 '외 N건'에 붙어, 유죄 선고에 확정 사건이 섞였음)
      return { person, records: use, kinds: use.map(outcomeOf) };
    });
    const t = tally(entries), count = t.people; // 그 결과인 사건이 하나라도 있는 사람 (한 사람이 여러 칸에 들어갈 수 있음) · t.trials: 같은 규칙의 재판 건수
    if (outcome && !count(outcome)) outcome = ''; // 특검을 바꿔 그 갈래가 비면 전체로
    const pref = prefOf();
    const rows = searching ? search.entries.map(({ person, personMatch, records }) => personMatch
      ? row(person, records, sel, { searchResult: true, pref })
      : records.map(rec => row(person, [rec], sel, { searchResult: true, caseMatch: true })).join(''))
      : sorted(entries.filter(x => !outcome || x.kinds.includes(outcome))
        .map(x => outcome ? { ...x, records: x.records.filter((r, i) => x.kinds[i] === outcome) } : x))
        .map(x => row(x.person, x.records, sel, { pref }));
    const sum = searching || !entries.length ? '' : `<div class="list-sum" role="group" aria-label="최근 판단으로 거르기">
      ${OUTCOMES.filter(([k]) => count(k)).map(([k, label]) => `<button data-outcome="${k}" aria-pressed="${outcome === k}" class="${outcome === k ? 'is-active' : ''}" title="${label} ${count(k)}명 · 재판 ${t.trials(k)}건 (공동피고인 재판은 한 건${k === 'final' ? ', 피고인 전원이 확정된 재판만' : ''})">${label.replace(/ 선고$/, '<span class="list-sum__lx"> 선고</span>')}<span class="list-sum__n"><b>${count(k)}</b>명<i><span class="list-sum__dot"> ·</span> ${t.trials(k)}건</i></span></button>`).join('')}
      ${outcome ? `<span class="list-sum__note">${count(outcome)}명 · ${t.trials(outcome)}건 · 다시 누르면 전체 ${entries.length}명 · ${t.totalTrials}건</span>` : ''}
      ${mobileSort()}
    </div>`;
    // 표 머리는 위에 고정 (칼럼 머리를 누르면 정렬)
    const head = rows.length ? headHtml(searching) : '';
    $('#listPane').innerHTML = sum + head
      + (rows.length ? rows.join('') : '<p class="empty">검색 결과가 없습니다.</p>');
  }

  // row · nextOf: 지금 재판(now.js)이 같은 줄을 씀 / toggle: 지금 재판의 '외 N건' 펼치기
  return { render, outcomeOf, tally, row, nextOf, toggle: id => (expanded.has(id) ? expanded.delete(id) : expanded.add(id)) };
})();
