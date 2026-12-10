// 타임라인: 날짜가 기록된 심급만 모아 날짜순으로. 같은 날·같은 재판부·같은 사건 선고는 한 줄로 묶음.
const TimelineView = (() => {
  // 2024.12.3 밤 경과 (1심 판결문 범죄사실의 시각 · '그날 밤' 탭과 같은 기준)
  const NIGHT = [
    ['22:27', '대통령 윤석열, 비상계엄 선포'],
    ['23:23', '계엄사령부 포고령 1호 공고'],
    ['12.4 01:03', '국회 본회의, 재석 190명 전원 찬성으로 계엄 해제 요구 결의안 가결'],
    ['12.4 04:26', '대통령, 계엄 해제 방침 발표'],
    ['12.4 04:27~04:29', '국무회의, 계엄 해제안 의결'],
  ];

  const hasFinality = text => /확정(?!\s*(?:여부|전|아님|미확인|되지))/.test(String(text || '').replace(/미\s*확정/g, ''));

  function kind(text, upcoming) {
    if (upcoming) return 'upcoming';
    if (/파기|환송/.test(text)) return 'remand';
    if (hasFinality(text)) return 'final';
    const guilty = /징역|금고|벌금|무기|사형|선고유예|유죄(?!\s*(?:아님|여부|판단\s*(?:전|없음|미확인)))/.test(text);
    if (/무죄|공소기각/.test(text)) return guilty ? 'mixed' : 'acquit';
    return guilty ? 'guilty' : 'other';
  }

  const NO_APPEAL = /^(항소|상고)\s*(없음|취하|포기)/;
  const FILING = /^(항소|상고)(심)?\s*(제출|제기|배당)/;
  // 1심 기록이 따로 있어도 이 항소심 기일은 법원이 병합한 사건번호로 한 번만 표시합니다.
  const MERGED_APPEAL = /^서울고법\s+.*\b2026노648\b/;

  function hearingTime(fields) {
    const source = fields.filter(Boolean).join(' · ');
    const exact = /(?:(오전|오후)\s*)?(\d{1,2})(?::(\d{2})\b|시(?:\s*(\d{1,2})분)?)/.exec(source);
    if (exact) {
      const [, period, hour, minutes, koreanMinutes] = exact;
      const hours = period ? +hour % 12 + (period === '오후' ? 12 : 0) : +hour;
      return { label: exact[0], order: hours * 60 + Number(minutes || koreanMinutes || 0) };
    }
    const period = source.match(/오전|오후/)?.[0] || '';
    return { label: period, order: period === '오전' ? 719.5 : period === '오후' ? 1439.5 : 1440 };
  }

  const ascending = (a, b) => a.date - b.date || a.time.order - b.time.order;
  const recent = (a, b) => b.date - a.date || a.time.order - b.time.order;

  function collect(list, agency, search) {
    const today = todaySeoul();
    const groups = new Map();
    for (const p of list) for (const r of search ? search.recordsFor(p) : p.records) {
      if (agency !== 'all' && r.agency !== agency) continue;
      // 추가 일정의 다섯째 값이 'case'면 사건 기일만 공개됐고 출석 대상은 확인되지 않은 경우입니다.
      [...(r.stages || []).map((s, i) => [s, i === 2 ? '대법원' : (i + 1) + '심']), ...(r.next || []).map(n => [n, n[3] || '환송심'])].forEach(([s, stageLabel]) => {
        const [result = '', court = '', day = ''] = s;
        const m = day.match(/(\d{4})\.(\d{2})\.(\d{2})/);
        if (!m) return;
        const upcoming = /예정/.test(day) || /예정/.test(result) || m[0] > today;
        if (!upcoming && (/보도|제출|배당/.test(day) || FILING.test(result))) return;
        const finality = NO_APPEAL.test(result) && (hasFinality(result) || hasFinality(r.status));
        if (!finality && /없음|포기|취하/.test(result) && !/징역|금고|벌금|무죄|유죄/.test(result)) return;
        const text = finality && !hasFinality(result) ? r.status : s.held || result; // 지난 보통 공판은 '공판'(stale.js가 심급 칸을 '재판 중'으로 바꿔도)
        const stage = finality ? result.startsWith('항소') ? '1심' : '2심' : stageLabel;
        const time = hearingTime([day, court, result]);
        const caseOnly = s[4] === 'case';
        const merged = stage === '2심' && MERGED_APPEAL.test(court);
        const key = [m[0], time.order, court, r.agency, stage, caseOnly,
          merged ? '2026노648' : [r.family || r.id, text, upcoming].join('|')].join('|');
        if (!groups.has(key)) groups.set(key, {
          date: new Date(+m[1], +m[2] - 1, +m[3]), ymd: m[0], text, court: finality ? '' : court,
          stage, label: merged ? '내란 본류 · 병합 사건' : r.label, agency: r.agency,
          upcoming, caseOnly, merged, time, people: [],
        });
        const g = groups.get(key);
        g.upcoming = g.upcoming && upcoming;
        if (!caseOnly && !g.people.some(v => v.p.id === p.id && v.caseId === r.id)) {
          g.people.push({ p, caseId: r.id, label: r.label, text, main: r.family === 'main' });
        }
      });
    }
    return [...groups.values()];
  }

  // 일정 제목: 내부 메모를 빼고, '판단 전'·'선고 전'만 남으면 '심리 중'
  const tlText = t => /^((선고|공판) )?결과 확인 중$/.test(t) ? t
    : dropMemo(t).split(' · ').filter(x => x && !/^(판단|선고) 전$/.test(x)).join(' · ') || '심리 중';
  const personCount = e => new Set(e.people.map(v => v.p.id)).size;
  const eventText = e => {
    if (!e.merged) return tlText(e.text);
    if (e.upcoming) return tlText(e.text).replace(/ · 내란 본류 항소심에 병합$/, '');
    const results = new Set(e.people.map(v => tlText(v.text)));
    return results.size > 1 ? '피고인·사건별 선고' : tlText(e.text);
  };
  const KIND_LABEL = { upcoming: '예정', remand: '파기환송', acquit: '무죄', final: '확정', guilty: '유죄', mixed: '일부 유죄', other: '절차' };
  const kindLabel = (k, text) => k === 'acquit' && /공소기각/.test(text) ? '공소기각' : KIND_LABEL[k];
  const WEEK = '일월화수목금토';
  const dday = date => {
    const [y, m, d] = todaySeoul().split('.').map(Number);
    const n = Math.round((date - new Date(y, m - 1, d)) / 864e5);
    return n === 0 ? '오늘' : n > 0 ? `D-${n}` : '';
  };

  // 선택한 인물 연동: sel = { id, caseId }. 일정을 좁히지 않고 그 인물 일정만 강조
  // (인물별로 좁혀 보기는 위 검색창으로)
  let sel = null;
  const mine = e => !!sel && e.people.some(v => v.p.id === sel.id);

  // 날짜 | 결과 표지 + 결과 · 사건 · 인물 · 재판부
  function personLink(e, v) {
    const label = e.merged && !v.main ? ` · ${v.label}` : '';
    const result = e.merged && !e.upcoming ? ` · ${tlText(v.text)}` : '';
    return `<button class="pill pill--person ${sel?.id === v.p.id ? 'is-me' : ''}" data-id="${esc(v.p.id)}" data-case-link="${esc(v.caseId)}"${cal.query ? ' data-search-result' : ''}>${avatar(v.p, 'ava--sm')}${esc(v.p.name + label + result)}</button>`;
  }

  const card = e => {
    const text = eventText(e), k = kind(text, e.upcoming);
    const dd = e.upcoming ? dday(e.date) : '';
    const court = [dropMemo(e.court), e.court.includes(e.time.label) ? '' : e.time.label].filter(Boolean).join(' · ');
    return `
    <article class="tl-item ${mine(e) ? 'is-mine' : ''}">
      <div class="tl-item__when">
        <time datetime="${esc(e.ymd.replaceAll('.', '-'))}">${esc(e.ymd.slice(5))}</time>
        <span>${WEEK[e.date.getDay()]}요일</span>
        ${dd ? `<span class="tl-dday">${dd}</span>` : ''}
      </div>
      <div class="tl-item__body">
        <p class="tl-item__result">${k === 'upcoming' ? '' : `<span class="kind kind--${k}">${kindLabel(k, text)}</span>`}${esc(text)}</p>
        <p class="tl-item__meta">${esc(e.stage)} · <b class="tl-item__case">${esc(e.label)}</b> · ${esc(e.agency)}${court ? ` · ${esc(court)}` : ''}</p>
        ${e.caseOnly ? '<p class="caption">사건 기일 · 출석 대상 미확인</p>' : `<div class="tl-item__people">${e.people.map(v => personLink(e, v)).join('')}</div>`}
      </div>
    </article>`;
  };

  // 월별로 묶어 머리글(고정)을 붙임
  function byMonth(events) {
    const months = new Map();
    events.forEach(e => {
      const m = e.ymd.slice(0, 4) + '년 ' + Number(e.ymd.slice(5, 7)) + '월';
      if (!months.has(m)) months.set(m, []);
      months.get(m).push(e);
    });
    return [...months].map(([m, list]) =>
      `<h4 class="tl-month">${esc(m)}<small>${list.length}건</small></h4>${list.map(card).join('')}`).join('');
  }

  // 보기: 달력(기본) · 목록. 달력은 한 달씩, 날짜를 누르면 그날 일정만 아래에 모아 봄
  const cal = { kind: 'all', mode: 'line', month: null, day: null, selId: null, query: '', agency: null }; // 사내판: 기본 보기는 세로형 타임라인, kind = 종류 필터(달력·타임라인 공통)
  const monthName = ym => `${ym.slice(0, 4)}년 ${Number(ym.slice(5, 7))}월`;
  let lastEvents = [];

  function pickMonth(events, months) {
    const now = todaySeoul().slice(0, 7);
    const my = sel ? events.filter(mine) : [];
    if (my.length) { // 선택한 인물: 다가오는 첫 일정, 없으면 가장 최근 일정이 있는 달
      const up = my.filter(e => e.upcoming).sort(ascending)[0];
      return (up || my.sort(recent)[0]).ymd.slice(0, 7);
    }
    return months.includes(now) ? now : (months.find(m => m >= now) || months[months.length - 1] || now);
  }

  function calendarHtml(events, modes = '') {
    const months = [...new Set(events.map(e => e.ymd.slice(0, 7)))].sort();
    const selId = sel?.id || null;
    if (!cal.query && selId !== cal.selId) {
      // 사람을 골랐을 때 보던 달에 그 사람 일정이 있거나, 선택을 해제했으면 보던 달·날짜를 그대로 (그날 일정에서 사람을 눌러도 달이 바뀌지 않게)
      const keep = cal.month && (!selId || events.some(e => e.ymd.startsWith(cal.month) && mine(e)));
      if (!keep) { cal.month = null; cal.day = null; }
    }
    cal.selId = selId;
    if (!cal.month) cal.month = pickMonth(events, months);
    const today = todaySeoul();
    const [y, m] = cal.month.split('.').map(Number);
    const lead = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
    const byDay = new Map();
    events.filter(e => e.ymd.startsWith(cal.month)).forEach(e => { if (!byDay.has(e.ymd)) byDay.set(e.ymd, []); byDay.get(e.ymd).push(e); });
    const cells = [];
    // 높이가 낮은 데스크톱(노트북 등)은 칸마다 두 줄까지(이름 2개, 또는 이름 1개 + '+N건') → 한 달이 한 화면에 들어오게
    const short = !isMobile() && innerHeight < 900;
    for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell is-blank" aria-hidden="true"></span>');
    for (let d = 1; d <= days; d++) {
      const ymd = `${cal.month}.${String(d).padStart(2, '0')}`;
      const list = (byDay.get(ymd) || []).sort((a, b) => ascending(a, b) || mine(b) - mine(a) || personCount(b) - personCount(a));
      const wd = (lead + d - 1) % 7;
      const show = short ? (list.length > 2 ? 1 : list.length) : Math.min(3, list.length);
      const evs = list.slice(0, show).map(e => { const text = eventText(e), k = kind(text, e.upcoming), n = personCount(e);
        const who = e.caseOnly ? e.label : `${e.people[0].p.name}${n > 1 ? ` 외 ${n - 1}명` : ''}`;
        return `<span class="cal-ev cal-ev--${k} ${mine(e) ? 'is-mine' : ''}" title="${esc([who, e.time.label, text].filter(Boolean).join(' · '))}"><i class="cal-dot cal-dot--${k}"></i><b>${esc(who)}</b><span class="cal-ev__t"> ${esc(text)}</span></span>`; }).join('');
      const dots = list.slice(0, 4).map(e => `<i class="cal-dot cal-dot--${kind(eventText(e), e.upcoming)}"></i>`).join('');
      cells.push(`<button class="cal-cell ${list.length ? 'has-ev' : ''} ${list.some(mine) ? 'is-mine' : ''} ${ymd === today ? 'is-today' : ''} ${ymd === cal.day ? 'is-active' : ''} ${wd === 0 ? 'is-sun' : ''}"
        data-tl-day="${ymd}" ${list.length ? '' : 'disabled'} aria-pressed="${ymd === cal.day}" aria-label="${m}월 ${d}일 ${list.length ? `재판 일정 ${list.length}건` : '일정 없음'}">
        <span class="cal-d">${d}</span><span class="cal-evs">${evs}${list.length > show ? `<span class="cal-more">+${list.length - show}건</span>` : ''}</span><span class="cal-dots" aria-hidden="true">${dots}</span></button>`);
    }
    const i = months.indexOf(cal.month);
    const prev = i > 0 ? months[i - 1] : months.filter(x => x < cal.month).pop();
    const next = i >= 0 ? months[i + 1] : months.find(x => x > cal.month);
    const dayOn = cal.day && cal.day.startsWith(cal.month);
    const shown = dayOn ? (byDay.get(cal.day) || []) : [...byDay.values()].flat().sort(ascending);
    // 이번 달 전체: 오늘 이후 일정을 먼저(가까운 순), 지난 일정은 아래 '이 달 지난 일정'에 최근 순 — 처음 들어오면 지난 일정부터 보이던 문제
    const thisMonth = !dayOn && cal.month === today.slice(0, 7);
    const ahead = thisMonth ? shown.filter(e => e.ymd >= today) : shown, behind = thisMonth ? shown.filter(e => e.ymd < today).sort(recent) : [];
    // 이번 달 끝 무렵: 앞으로 7일 안의 다음 달 일정도 이어서 보여 줌 — 달이 바뀌는 주에 처음 화면 '다가오는 선고'(7일)와 어긋나지 않게 (2026-11-29)
    const [ty, tm, td] = today.split('.').map(Number), weekEnd = new Date(Date.UTC(ty, tm - 1, td + 7)).toISOString().slice(0, 10).replace(/-/g, '.');
    const spill = thisMonth ? events.filter(e => e.ymd.slice(0, 7) > cal.month && e.ymd <= weekEnd).sort(ascending) : [];
    const spillHead = spill.length ? `<h4 class="tl-month">${Number(spill[0].ymd.slice(5, 7))}월 · 앞으로 7일 안<small>${spill.length}건 · ${Number(weekEnd.slice(5, 7))}월 ${Number(weekEnd.slice(8))}일까지</small></h4>${spill.map(card).join('')}` : '';
    const years = [...new Set(months.map(x => x.slice(0, 4)))];
    return `
      <div class="cal-nav">
        <button class="icon-btn" data-tl-month="${prev || ''}" ${prev ? '' : 'disabled'} aria-label="이전 일정이 있는 달">‹</button>
        <h3 class="cal-nav__title">${monthName(cal.month)}</h3>
        <button class="icon-btn" data-tl-month="${next || ''}" ${next ? '' : 'disabled'} aria-label="다음 일정이 있는 달">›</button>
        <button class="btn btn--secondary btn--sm cal-nav__today" data-tl-month="${today.slice(0, 7)}">오늘</button>
        ${modes}
      </div>
      <div class="cal-months chips" aria-label="일정이 있는 달">${years.map(yr => `<span class="cal-year">${yr}</span>${months.filter(x => x.startsWith(yr)).map(x =>
        `<button data-tl-month="${x}" class="${x === cal.month ? 'is-active' : ''}">${Number(x.slice(5))}월</button>`).join('')}`).join('')}</div>
      <div class="cal-grid" role="group" aria-label="${monthName(cal.month)} 달력">${[...WEEK].map((w, k) => `<span class="cal-wd ${k === 0 ? 'is-sun' : ''}">${w}</span>`).join('')}${cells.join('')}</div>
      <p class="cal-legend"><span class="kind kind--guilty">유죄</span><span class="kind kind--mixed">일부 유죄</span><span class="kind kind--acquit">무죄·공소기각</span><span class="kind kind--final">확정</span><span class="kind kind--upcoming">예정</span></p>
      <h3 class="section-title tl-section cal-day-head" id="tl-day">${dayOn ? `${Number(cal.day.slice(5, 7))}월 ${Number(cal.day.slice(8))}일` : thisMonth ? `${Number(cal.month.slice(5))}월 · 오늘부터` : `${Number(cal.month.slice(5))}월 전체`}<small>${thisMonth ? `${ahead.length}건 · 이 달 ${shown.length}건` : `${shown.length}건`}${dayOn ? ' · <button class="link-btn" data-tl-day="">이 달 전체 보기</button>' : ''}</small></h3>
      ${!shown.length && !spill.length ? `<p class="empty">${cal.query ? '이 달에는 검색 조건에 맞는 재판 일정이 없습니다.' : '이 달에는 기록된 재판 일정이 없습니다.'}</p>`
        : thisMonth ? `${ahead.length ? ahead.map(card).join('') : '<p class="empty">이 달에 남은 재판 일정이 없습니다.</p>'}${spillHead}${behind.length ? `<h4 class="tl-month">이 달 지난 일정<small>${behind.length}건 · 최근 순</small></h4>${behind.map(card).join('')}` : ''}`
        : shown.map(card).join('')}`;
  }

  function listHtml(events) {
    const upcoming = events.filter(e => e.upcoming).sort(ascending);
    const past = events.filter(e => !e.upcoming).sort(recent);
    return `
      <div class="tl-summary">
        ${upcoming.length ? `<button data-tl-jump="upcoming">다가오는 일정<b>${upcoming.length}</b></button>` : ''}
        <button data-tl-jump="past">지난 재판 기록<b>${past.length}</b></button>
        ${cal.query ? '' : '<button data-tl-jump="night">시작점 · 2024.12.3 밤</button>'}
      </div>
      ${upcoming.length ? `<h3 class="section-title tl-section" id="tl-upcoming">다가오는 일정<small>가까운 날짜순</small></h3>${byMonth(upcoming)}` : ''}
      <h3 class="section-title tl-section" id="tl-past">지난 재판 기록<small>최근 날짜순</small></h3>
      ${past.length ? byMonth(past) : '<p class="empty">이 조건에 해당하는 선고 기록이 없습니다.</p>'}`;
  }

  // ── 사내판: 세로형 타임라인(vtimeline.js) ──
  // 같은 날·같은 재판부·같은 사건 선고는 카드 하나, 피고인은 링크(누르면 재판 상세)
  function toItems(events) {
    return events.map((e, i) => {
      const text = eventText(e), k = kind(text, e.upcoming);
      return {
        id: `${e.ymd}|${i}`, date: e.ymd, time: e.time.label,
        title: `${e.stage} ${text}`, detail: `${e.label} · ${e.agency}`, meta: dropMemo(e.court),
        type: kindLabel(k, text), kind: k, mine: mine(e),
        note: e.caseOnly ? '사건 기일 · 출석 대상 미확인' : '',
        links: e.caseOnly ? [] : e.people.map(v => ({ label: v.p.name + (e.merged && !v.main ? ` · ${v.label}` : ''), id: v.p.id, caseId: v.caseId, me: sel?.id === v.p.id, search: !!cal.query, avatar: avatar(v.p, 'ava--sm') })),
      };
    });
  }
  // 종류 필터: 판결·선고 = 법원 판단(유죄·무죄·확정·공소기각·파기환송 등) + 앞으로 잡힌 선고 / 공판·절차 = 그 밖
  const VERDICT_KINDS = ['acquit', 'final', 'guilty', 'mixed', 'remand'];
  const isVerdictEv = e => { const t = eventText(e), k = kind(t, e.upcoming); return VERDICT_KINDS.includes(k) || (k === 'upcoming' && /선고/.test(t)); };
  const kindPass = e => cal.kind === 'all' || (cal.kind === 'verdict' ? isVerdictEv(e) : !isVerdictEv(e));
  const shownEvents = () => lastEvents.filter(kindPass);
  const modesHtml = () => `
      <div class="tl-modes"><nav class="segmented segmented--sm" aria-label="타임라인 보기">
        <button data-tl-mode="line" class="${cal.mode === 'line' ? 'is-active' : ''}" aria-pressed="${cal.mode === 'line'}">타임라인</button>
        <button data-tl-mode="cal" class="${cal.mode === 'cal' ? 'is-active' : ''}" aria-pressed="${cal.mode === 'cal'}">달력</button></nav>
        <nav class="segmented segmented--sm tl-kind" aria-label="일정 종류">${[['all', '모든 종류', lastEvents.length], ['verdict', '판결·선고', lastEvents.filter(isVerdictEv).length], ['proc', '공판·절차', lastEvents.filter(e => !isVerdictEv(e)).length]].map(([k, t, n]) =>
          `<button data-tl-kind="${k}" class="${cal.kind === k ? 'is-active' : ''}" aria-pressed="${cal.kind === k}"${k === 'verdict' ? ' title="법원 판단(유죄·무죄·확정 등)과 앞으로 잡힌 선고"' : k === 'proc' ? ' title="공판·결심·준비기일 등 절차"' : ''}>${t} <small>${n}</small></button>`).join('')}</nav></div>`;
  function paintLine(pane) {
    pane.innerHTML = `<div class="vtl" id="vtl"></div>`;
    VTimeline.mount($('#vtl', pane), toItems(shownEvents()), { sig: `${cal.agency}|${cal.query}|${lastEvents.length}|${cal.kind}`, lead: modesHtml() });
  }

  function paint() {
    const pane = $('#timelinePane');
    pane.classList.toggle('is-cal', cal.mode === 'cal');
    pane.classList.toggle('is-vtl', cal.mode === 'line');
    const modeBar = modesHtml();
    if (cal.query && !lastEvents.length) {
      pane.classList.remove('is-vtl');
      pane.innerHTML = `${modeBar}<p class="empty">검색 조건에 맞는 재판 일정이 없습니다.</p>`;
      return;
    }
    if (cal.mode === 'line') return paintLine(pane);
    pane.innerHTML = `
      ${modeBar}${cal.mode === 'list' ? listHtml(shownEvents()) : calendarHtml(shownEvents())}
      ${cal.query ? '' : `<details class="tl-night" id="tl-night"><summary>시작점 · 2024년 12월 3일 밤</summary>
        <ol>${NIGHT.map(([t, d]) => `<li><time>${esc(t)}</time>${esc(d)}</li>`).join('')}</ol>
      </details>`}`;
    // 모바일: 달 칩 줄이 가로로 넘치면 고른 달이 보이게 (그 줄 안에서만)
    const row = $('.cal-months', pane), on = row && $('.is-active', row);
    if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2;
  }

  function render(list, agency, selected = null, search = null) {
    sel = selected;
    const pane = $('#timelinePane');
    if (pane.hidden) return;
    const query = search?.query || '';
    const searchChanged = query !== cal.query || (query && agency !== cal.agency);
    if (searchChanged) {
      cal.month = null;
      cal.day = null;
      pane.scrollTop = 0;
    }
    cal.query = query;
    cal.agency = agency;
    lastEvents = collect(list, agency, query ? search : null);
    shownCount = lastEvents.length;
    paint();
  }

  // 달력 조작: 다시 그려도 타임라인 영역의 스크롤 위치가 튀지 않게
  $('#timelinePane').addEventListener('click', e => {
    const t = e.target.closest('[data-tl-mode],[data-tl-month],[data-tl-day],[data-tl-kind]');
    if (!t || t.disabled) return;
    const pane = $('#timelinePane'), keep = pane.scrollTop;
    if (t.dataset.tlMode) { cal.mode = t.dataset.tlMode; }
    if (t.dataset.tlKind) { cal.kind = t.dataset.tlKind; cal.day = null; } // 종류를 바꾸면 고른 날 해제(그날이 걸러질 수 있어서)
    if (t.dataset.tlMonth) { cal.month = t.dataset.tlMonth; cal.day = null; }
    const pickedDay = t.hasAttribute('data-tl-day');
    if (pickedDay) cal.day = t.dataset.tlDay && t.dataset.tlDay !== cal.day ? t.dataset.tlDay : null; // 같은 날 두 번 → 해제
    paint();
    pane.scrollTop = t.dataset.tlMode ? 0 : keep;
    if (pickedDay && cal.day) { // 고른 날의 일정이 보이도록 영역 안에서만 이동
      const h = $('#tl-day', pane);
      pane.scrollTo({ top: h.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 8, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  });

  $('#timelinePane').addEventListener('click', e => {
    const b = e.target.closest('[data-tl-jump]');
    if (!b) return;
    const t = $('#tl-' + b.dataset.tlJump);
    if (t.tagName === 'DETAILS') t.open = true;
    const pane = $('#timelinePane'); // 타임라인 영역 안에서만 스크롤
    pane.scrollTo({ top: t.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 8, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });

  // 타임라인 탭으로 들어오면 보던 보기(기본: 세로형 타임라인)를 맨 위에서 보여 줌 (사내판)
  function focusCalendar() {
    const pane = $('#timelinePane');
    pane.scrollTop = 0;
  }

  // 전체 기간에서 현재 검색·특검 조건에 맞는 일정 수 (카드 제목 배지용)
  let shownCount = 0;
  // collect·kind·kindLabel·tlText: 지금 재판(now.js)이 같은 일정 계산을 씀 (사내판 추가)
  return { render, count: () => shownCount, focusCalendar, mode: () => cal.mode, collect, kind, kindLabel, tlText };
})();
