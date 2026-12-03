// 세로형 타임라인 (타임라인 보기의 세 번째 방식 '타임라인')
// 왼쪽 연월 탐색 메뉴(약 18%) + 오른쪽 세로 타임라인(약 82%). 미래 일정은 위, 과거 이력은 아래, 그 사이에 TODAY 구분선.
//
// 데이터는 JSON 배열로 받습니다(VTimeline.mount(root, items, opts)). 항목 하나:
//   { id, date: 'YYYY.MM.DD' | 'YYYY-MM-DD', time?, title, detail?, meta?, type?, kind?, note?, mine?,
//     links?: [{ label, href? } | { label, id, caseId, me? }] }   // id·caseId가 있으면 그 인물의 재판 상세를 엶
// 실제 API·DB로 바꿀 때는 이 형식의 배열만 넘기면 됩니다(timeline.js의 toItems가 지금 데이터 → 이 형식).
// 기능별로 나눔: Dates(날짜) · Group(정렬·연월 묶기) · Render(그리기) · Scroll(이동·스크롤 연동·지연 불러오기) · 필터(state.filter)
const VTimeline = (() => {
  const WEEK = '일월화수목금토';
  const PER_DAY = 3;   // 한 날짜에 카드가 이보다 많으면 접기
  const STEP_UP = 2;   // 위로(미래) 더 불러올 때 달 수
  const STEP_DOWN = 3; // 아래로(과거) 더 불러올 때 달 수

  // ── Dates: 날짜 문자열 다루기 (내부 표기 'YYYY.MM.DD') ──
  const Dates = {
    norm: s => String(s || '').trim().replace(/-/g, '.').slice(0, 10),
    month: d => d.slice(0, 7),
    obj: d => { const [y, m, dd] = d.split('.').map(Number); return new Date(y, m - 1, dd); },
    label: d => `${d} (${WEEK[Dates.obj(d).getDay()]})`,
    monthLabel: m => `${m.slice(0, 4)}년 ${Number(m.slice(5, 7))}월`,
    status: (d, today) => d > today ? 'future' : d === today ? 'today' : 'past', // 날짜 기준으로 자동
    // from부터 to까지(둘 다 'YYYY.MM') 모든 달, 최신이 앞
    monthsBetween(from, to) {
      const out = []; let [y, m] = to.split('.').map(Number); const [fy, fm] = from.split('.').map(Number);
      while (y > fy || (y === fy && m >= fm)) { out.push(`${y}.${String(m).padStart(2, '0')}`); if (--m === 0) { m = 12; y--; } }
      return out;
    },
  };

  // ── Group: 정렬(날짜 내림차순) · 날짜별 · 연월별 묶기 ──
  const Group = {
    sortDesc: items => [...items].sort((a, b) => b.date.localeCompare(a.date) || String(b.time || '').localeCompare(String(a.time || ''))),
    byDate(items) {
      const map = new Map();
      items.forEach(it => { if (!map.has(it.date)) map.set(it.date, []); map.get(it.date).push(it); });
      return [...map].map(([date, list]) => ({ date, items: list }));
    },
    // 오늘이 든 달은 데이터가 없어도 만들어 TODAY 구분선을 넣음
    byMonth(items, today) {
      const map = new Map();
      Group.byDate(items).forEach(g => { const m = Dates.month(g.date); if (!map.has(m)) map.set(m, []); map.get(m).push(g); });
      if (!map.has(Dates.month(today))) map.set(Dates.month(today), []);
      return [...map].sort((a, b) => b[0].localeCompare(a[0])).map(([month, days]) => ({ month, days }));
    },
  };

  // ── 상태 (다시 그려도 유지: 필터·펼친 연도·펼친 날짜·불러온 범위·스크롤) ──
  const st = { filter: 'all', openYears: null, expanded: new Set(), range: null, scrollTop: null, sig: '', spy: '' };
  let io = null, ctx = null, todayCount = { fut: 0, past: 0, now: 0 };

  // ── Render ──
  const linkHtml = l => l.id
    ? `<button class="pill pill--person ${l.me ? 'is-me' : ''}" data-id="${esc(l.id)}"${l.caseId ? ` data-case-link="${esc(l.caseId)}"` : ''}${l.search ? ' data-search-result' : ''}>${l.avatar || ''}${esc(l.label)}</button>`
    : /^https?:/.test(l.href) ? `<a class="vtl-link" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>` : `<a class="vtl-link" href="${esc(l.href)}">${esc(l.label)}</a>`;
  function cardHtml(it, status) {
    const badge = status === 'future' ? '<span class="vtl-badge vtl-badge--future">예정</span>' : status === 'today' ? '<span class="vtl-badge vtl-badge--today">오늘</span>' : '';
    const type = it.type && !(status !== 'past' && it.kind === 'upcoming') ? `<span class="kind kind--${esc(it.kind || 'other')}">${esc(it.type)}</span>` : '';
    // 2줄: ① 표지 · 제목 · 사건·특검 · 시간  ② 재판부 · 인물(작은 칩)
    return `
      <article class="vtl-card is-${status} ${it.mine ? 'is-mine' : ''}">
        <div class="vtl-card__l1">${badge}${type}<h4 class="vtl-card__title">${esc(it.title)}</h4>${it.detail ? `<span class="vtl-card__detail">${(([c, ...rest]) => `<b class="vtl-card__case">${esc(c)}</b>${rest.length ? ` · ${esc(rest.join(' · '))}` : ''}`)(String(it.detail).split(' · '))}</span>` : ''}${it.time ? `<time class="vtl-card__time">${esc(it.time)}</time>` : ''}</div>
        ${it.meta || it.note || (it.links || []).length ? `<div class="vtl-card__l2">${it.meta ? `<span class="vtl-card__meta">${esc(it.meta)}</span>` : ''}${it.note ? `<span class="vtl-card__meta">${esc(it.note)}</span>` : ''}${(it.links || []).length ? `<span class="vtl-card__links">${it.links.map(linkHtml).join('')}</span>` : ''}</div>` : ''}
      </article>`;
  }
  function dayHtml(g, today) {
    const status = Dates.status(g.date, today);
    const open = st.expanded.has(g.date) || g.items.length <= PER_DAY + 1;
    const shown = open ? g.items : g.items.slice(0, PER_DAY);
    return `
      <section class="vtl-day is-${status}" data-date="${g.date}">
        <div class="vtl-day__when"><b>${esc(g.date)}</b><span>(${WEEK[Dates.obj(g.date).getDay()]})</span>${g.items.length > 1 ? `<small>${g.items.length}건</small>` : ''}</div>
        <span class="vtl-dot" aria-hidden="true"></span>
        <div class="vtl-day__cards">
          <h3 class="vtl-sr">${esc(Dates.label(g.date))}</h3>
          ${shown.map(it => cardHtml(it, status)).join('')}
          ${g.items.length > shown.length ? `<button class="vtl-more" data-vtl-more="${g.date}">${g.items.length - shown.length}건 더 보기 ▾</button>`
            : g.items.length > PER_DAY + 1 ? `<button class="vtl-more" data-vtl-more="${g.date}">접기 ▴</button>` : ''}
        </div>
      </section>`;
  }
  const todayHtml = today => `
    <div class="vtl-today" id="vtlToday" role="separator" aria-label="오늘 ${esc(Dates.label(today))}">
      <span class="vtl-today__label">TODAY</span><span class="vtl-today__date">${esc(Dates.label(today))}<small class="vtl-today__n">↑ 앞으로 ${todayCount.fut}건 · ↓ 지난 ${todayCount.past}건${todayCount.now ? ` · 오늘 ${todayCount.now}건` : ''}</small></span><span class="vtl-today__line"></span>
    </div>`;
  function monthHtml(mg, today) {
    const isTodayMonth = mg.month === Dates.month(today);
    let body = '';
    if (isTodayMonth) { // 미래 날짜 → TODAY → 오늘·과거 날짜
      const fut = mg.days.filter(d => d.date > today), rest = mg.days.filter(d => d.date <= today);
      body = fut.map(d => dayHtml(d, today)).join('') + todayHtml(today) + rest.map(d => dayHtml(d, today)).join('');
    } else body = mg.days.map(d => dayHtml(d, today)).join('');
    const n = mg.days.reduce((s, d) => s + d.items.length, 0);
    return `<section class="vtl-month" data-month="${mg.month}" id="vtl-m-${mg.month.replace('.', '-')}">
      <h3 class="vtl-month__head"><span class="vtl-month__dot" aria-hidden="true"></span><span class="vtl-month__t">${esc(Dates.monthLabel(mg.month))}<small>${n}건</small></span></h3>${body}</section>`;
  }
  function navHtml(allMonths, counts, today) {
    const years = [...new Set(allMonths.map(m => m.slice(0, 4)))];
    if (!st.openYears) st.openYears = new Set([today.slice(0, 4)]);
    return years.map(y => {
      const open = st.openYears.has(y);
      const ms = allMonths.filter(m => m.startsWith(y));
      const total = ms.reduce((s, m) => s + (counts.get(m) || 0), 0);
      return `<div class="vtl-year ${open ? 'is-open' : ''}">
        <button class="vtl-year__btn" data-vtl-year="${y}" aria-expanded="${open}"><span class="vtl-year__chev" aria-hidden="true">▸</span>${y}년<small>${total}</small></button>
        <ul class="vtl-year__months" ${open ? '' : 'hidden'}>${ms.map(m => `<li><button class="vtl-nav__m ${counts.get(m) ? '' : 'is-empty'} ${m === Dates.month(today) ? 'is-now' : ''}" data-vtl-month="${m}">${Number(m.slice(5))}월<small>${counts.get(m) || '–'}</small></button></li>`).join('')}</ul>
      </div>`;
    }).join('');
  }
  const selectHtml = (allMonths, counts) => `<select class="vtl-select" data-vtl-select aria-label="연월로 이동">${[...new Set(allMonths.map(m => m.slice(0, 4)))].map(y =>
    `<optgroup label="${y}년">${allMonths.filter(m => m.startsWith(y)).map(m => `<option value="${m}">${Dates.monthLabel(m)} · ${counts.get(m) || 0}건</option>`).join('')}</optgroup>`).join('')}</select>`;

  // ── Scroll: 이동 · 스크롤 연동(Scroll Spy) · 지연 불러오기 ──
  const smooth = () => (reducedMotion() ? 'auto' : 'smooth');
  function scrollToEl(el, center = false, behavior = smooth()) {
    const sc = ctx.scroller;
    const y = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop; // 스크롤 칸 기준 위치
    const top = y - (center ? sc.clientHeight / 2 - el.offsetHeight / 2 : 0);
    sc.scrollTo({ top: Math.max(0, top), behavior });
  }
  function spy() {
    const sc = ctx.scroller; if (!sc) return;
    const line = sc.getBoundingClientRect().top + 56;
    let cur = null;
    for (const s of ctx.list.querySelectorAll('.vtl-month')) { if (s.getBoundingClientRect().top <= line) cur = s.dataset.month; else break; }
    cur = cur || ctx.list.querySelector('.vtl-month')?.dataset.month;
    if (!cur || cur === st.spy) return;
    st.spy = cur;
    ctx.root.querySelectorAll('.vtl-nav__m').forEach(b => { const on = b.dataset.vtlMonth === cur; b.classList.toggle('is-active', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    const y = cur.slice(0, 4);
    if (!st.openYears.has(y)) { st.openYears.add(y); toggleYear(y, true); }
    const on = ctx.root.querySelector('.vtl-nav__m.is-active'), nav = ctx.root.querySelector('.vtl-nav');
    if (on && nav) { const r = on.getBoundingClientRect(), nr = nav.getBoundingClientRect(); if (r.top < nr.top || r.bottom > nr.bottom) nav.scrollTop += r.top - nr.top - nr.height / 3; }
    const sel = ctx.root.querySelector('[data-vtl-select]'); if (sel) sel.value = cur;
  }
  // 범위(불러온 달) 다시 그리기. 위쪽(미래)에 덧붙일 때는 보던 자리가 움직이지 않게 늘어난 높이만큼 내려 줌
  function paintList(prepend = false) {
    const sc = ctx.scroller, oldH = sc.scrollHeight, oldTop = sc.scrollTop;
    const { months } = ctx;
    const [a, b] = st.range;
    ctx.list.innerHTML = `
      <div class="vtl-edge vtl-edge--top" data-vtl-edge="top">${a > 0 ? `<button class="vtl-load" data-vtl-load="up">미래 일정 더 불러오기 · ${Dates.monthLabel(months[a - 1].month)}부터</button>` : '<span class="vtl-end">가장 늦은 예정 일정입니다</span>'}</div>
      ${months.slice(a, b + 1).map(mg => monthHtml(mg, ctx.today)).join('')}
      ${!ctx.items.length ? '<p class="vtl-empty">조건에 맞는 일정이 없습니다.</p>' : ''}
      <div class="vtl-edge vtl-edge--bottom" data-vtl-edge="bottom">${b < months.length - 1 ? `<button class="vtl-load" data-vtl-load="down">과거 이력 더 불러오기 · ${Dates.monthLabel(months[b + 1].month)}까지</button>` : '<span class="vtl-end">가장 오래된 기록입니다</span>'}</div>`;
    if (prepend) sc.scrollTop = oldTop + (sc.scrollHeight - oldH);
    observeEdges();
    st.spy = ''; spy();
  }
  function load(dir) {
    const [a, b] = st.range, n = ctx.months.length;
    if (dir === 'up' && a > 0) { st.range = [Math.max(0, a - STEP_UP), b]; paintList(true); }
    if (dir === 'down' && b < n - 1) { st.range = [a, Math.min(n - 1, b + STEP_DOWN)]; paintList(false); }
  }
  // 끝에 닿으면 자동으로 더 불러옴(버튼도 남겨 둠: 키보드·스크린리더)
  function observeEdges() {
    io?.disconnect();
    if (!('IntersectionObserver' in window)) return;
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && ctx.ready) load(e.target.dataset.vtlEdge === 'top' ? 'up' : 'down'); }),
      { root: ctx.scroller, rootMargin: '160px 0px' });
    ctx.list.querySelectorAll('[data-vtl-edge]').forEach(el => io.observe(el));
  }
  // 그 달이 범위 밖이면 범위를 넓힌 뒤 이동
  function ensureMonth(m) {
    const i = ctx.months.findIndex(x => x.month === m);
    if (i < 0) return null;
    const [a, b] = st.range;
    if (i < a) { st.range = [i, b]; paintList(true); }
    if (i > b) { st.range = [a, i]; paintList(false); }
    return ctx.list.querySelector(`.vtl-month[data-month="${m}"]`);
  }
  function goMonth(m) {
    if (!ctx.counts.get(m) && m !== Dates.month(ctx.today)) {
      notice(`${Dates.monthLabel(m)}에는 기록된 재판 일정이 없습니다${st.filter !== 'all' ? ' (지금 필터 기준)' : ''}.`);
      // 가장 가까운 데이터가 있는 달로 이동
      const near = ctx.months.map(x => x.month).sort((x, y) => Math.abs(Dates.obj(x + '.01') - Dates.obj(m + '.01')) - Math.abs(Dates.obj(y + '.01') - Dates.obj(m + '.01')))[0];
      if (near) { const el = ensureMonth(near); if (el) scrollToEl(el); }
      return;
    }
    const el = ensureMonth(m); if (el) scrollToEl(el);
  }
  function goDate(d) {
    d = Dates.norm(d); if (!/^\d{4}\.\d{2}\.\d{2}$/.test(d)) return;
    if (d === ctx.today) return goToday();
    const days = ctx.months.flatMap(mg => mg.days.map(x => x.date));
    let target = days.find(x => x === d);
    if (!target) { // 없으면 가장 가까운 날짜
      target = days.sort((x, y) => Math.abs(Dates.obj(x) - Dates.obj(d)) - Math.abs(Dates.obj(y) - Dates.obj(d)))[0];
      notice(`${Dates.label(d)}에는 일정이 없어 가장 가까운 ${target ? Dates.label(target) : '날짜'}로 이동합니다.`);
    }
    if (!target) return;
    ensureMonth(Dates.month(target));
    const el = ctx.list.querySelector(`.vtl-day[data-date="${target}"]`);
    if (el) { scrollToEl(el, true); el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); }
  }
  function goToday(behavior = smooth()) {
    ensureMonth(Dates.month(ctx.today));
    const el = ctx.list.querySelector('#vtlToday'); if (el) scrollToEl(el, true, behavior);
  }
  let noticeT;
  function notice(msg) {
    const el = ctx.root.querySelector('.vtl-notice'); if (!el) return;
    el.textContent = msg; el.hidden = false;
    clearTimeout(noticeT); noticeT = setTimeout(() => { el.hidden = true; }, 3600);
  }
  function toggleYear(y, open) {
    const box = ctx.root.querySelector(`[data-vtl-year="${y}"]`)?.closest('.vtl-year'); if (!box) return;
    box.classList.toggle('is-open', open);
    box.querySelector('.vtl-year__btn').setAttribute('aria-expanded', open);
    box.querySelector('.vtl-year__months').hidden = !open;
  }

  // ── 붙이기 ──
  // opts: { today: 'YYYY.MM.DD', sig: 데이터가 바뀌었는지 판단할 문자열(바뀌면 오늘 위치로) }
  function mount(root, rawItems, opts = {}) {
    const today = Dates.norm(opts.today || todaySeoul());
    const all = Group.sortDesc(rawItems.map(it => ({ ...it, date: Dates.norm(it.date) })).filter(it => /^\d{4}\.\d{2}\.\d{2}$/.test(it.date)));
    const fresh = opts.sig !== st.sig;
    if (fresh) { st.sig = opts.sig; st.range = null; st.scrollTop = null; st.expanded.clear(); }
    // 필터: 전체 / 과거 이력(오늘 이전) / 미래 일정(오늘 포함 이후)
    const pass = it => st.filter === 'all' || (st.filter === 'past' ? it.date < today : it.date >= today);
    // 판결·선고: 법원 판단(유죄·무죄·확정·공소기각·파기환송 등) + 앞으로 잡힌 선고 / 공판·절차: 그 밖(공판·결심·준비기일 등)
    const items = all.filter(pass); // 종류 필터는 바깥(timeline.js)에서 걸러서 넘겨줌
    todayCount = { fut: items.filter(it => it.date > today).length, past: items.filter(it => it.date < today).length, now: items.filter(it => it.date === today).length };
    const months = Group.byMonth(items, today);
    const counts = new Map(months.map(mg => [mg.month, mg.days.reduce((s, d) => s + d.items.length, 0)]));
    // 왼쪽 메뉴: 조회 범위(가장 이른 ~ 가장 늦은 데이터, 오늘 포함)의 모든 달
    const ends = [all[all.length - 1]?.date || today, all[0]?.date || today, today].map(Dates.month).sort();
    const allMonths = Dates.monthsBetween(ends[0], ends[2]);

    root.innerHTML = `
      <div class="vtl-bar">
        ${opts.lead || ''}
        <form class="vtl-jump" data-vtl-jump><label class="vtl-sr" for="vtlDate">날짜로 이동</label>
          <input type="date" id="vtlDate" value="${today.replaceAll('.', '-')}"><button class="btn btn--secondary btn--sm" type="submit">이동</button></form>
        ${selectHtml(allMonths, counts)}
        <button class="btn btn--secondary btn--sm vtl-jumpbtn" data-vtl-jumpbtn aria-expanded="false">날짜</button>
        <button class="btn btn--primary btn--sm vtl-todaybtn" data-vtl-today>오늘로 이동</button>
      </div>
      <p class="vtl-notice" role="status" hidden></p>
      <div class="vtl-body">
        <nav class="vtl-nav" aria-label="연월 탐색">${navHtml(allMonths, counts, today)}</nav>
        <div class="vtl-scroll" tabindex="0" aria-label="세로 타임라인"><div class="vtl-list"></div></div>
      </div>`;
    ctx = { root, today, items, months, counts, scroller: root.querySelector('.vtl-scroll'), list: root.querySelector('.vtl-list'), ready: false };
    // 처음 범위: 오늘 달 기준 위로 2달 · 아래로 3달
    if (!st.range) {
      const ti = Math.max(0, months.findIndex(mg => mg.month === Dates.month(today)));
      st.range = [Math.max(0, ti - STEP_UP), Math.min(months.length - 1, ti + STEP_DOWN)];
    }
    st.range = [Math.min(st.range[0], months.length - 1), Math.min(st.range[1], months.length - 1)];
    const restore = st.scrollTop; // 그리기 전에 기억(그리는 중 스크롤 값이 0으로 바뀜)
    paintList(false);

    // 처음 들어오면 TODAY를 가운데로, 다시 그린 경우(상세 열기 등)는 보던 자리 그대로
    requestAnimationFrame(() => {
      if (restore == null) goToday('auto'); else ctx.scroller.scrollTop = restore;
      st.scrollTop = ctx.scroller.scrollTop;
      spy();
      setTimeout(() => { ctx.ready = true; }, 300); // 자리 잡기 전 자동 불러오기 방지
    });

    let raf = 0;
    ctx.scroller.addEventListener('scroll', () => { if (ctx.ready) st.scrollTop = ctx.scroller.scrollTop; cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); }, { passive: true });
    ctx.rawItems = rawItems; ctx.opts = opts;
    if (!root.dataset.vtlBound) { root.dataset.vtlBound = '1'; root.addEventListener('click', onClick); } // 필터로 다시 그려도 한 번만
    root.querySelector('[data-vtl-jump]').addEventListener('submit', e => { e.preventDefault(); goDate(e.target.querySelector('input').value); });
    root.querySelector('[data-vtl-select]').addEventListener('change', e => goMonth(e.target.value));
  }
  function onClick(e) {
      const t = e.target, root = ctx.root;
      const f = t.closest('[data-vtl-filter]');
      if (f) { st.filter = f.dataset.vtlFilter; st.range = null; st.scrollTop = null; return mount(root, ctx.rawItems, ctx.opts); }
      if (t.closest('[data-vtl-today]')) return goToday();
      const jb = t.closest('[data-vtl-jumpbtn]'); // 좁은 화면: 날짜 입력 열기·닫기
      if (jb) { const on = root.classList.toggle('show-jump'); jb.setAttribute('aria-expanded', on); if (on) root.querySelector('#vtlDate')?.focus(); return; }
      const y = t.closest('[data-vtl-year]');
      if (y) { const k = y.dataset.vtlYear, open = !st.openYears.has(k); open ? st.openYears.add(k) : st.openYears.delete(k); return toggleYear(k, open); }
      const m = t.closest('[data-vtl-month]'); if (m) return goMonth(m.dataset.vtlMonth);
      const more = t.closest('[data-vtl-more]');
      if (more) {
        const d = more.dataset.vtlMore, keep = ctx.scroller.scrollTop;
        st.expanded.has(d) ? st.expanded.delete(d) : st.expanded.add(d);
        paintList(false); ctx.scroller.scrollTop = keep; return;
      }
      const ld = t.closest('[data-vtl-load]'); if (ld) return load(ld.dataset.vtlLoad);
  }

  // 샘플 데이터(오늘 기준 과거·오늘·미래). v2/?vtl-sample#timeline 으로 열면 이 데이터로 그림
  function sample(today = todaySeoul()) {
    const base = Dates.obj(Dates.norm(today));
    const at = n => { const d = new Date(base); d.setDate(d.getDate() + n); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
    const rows = [[45, '2심 선고', '예정'], [20, '1심 결심 공판', '예정'], [9, '1심 선고', '예정'], [3, '2심 공판', '예정'], [3, '1심 공판', '예정'],
      [0, '1심 선고', '유죄'], [0, '공판준비기일', '절차'], [-2, '1심 선고', '무죄'], [-2, '1심 선고', '유죄'], [-2, '1심 선고', '유죄'], [-2, '1심 선고', '유죄'], [-2, '1심 선고', '유죄'],
      [-15, '대법원 선고', '확정'], [-40, '2심 선고', '유죄'], [-70, '1심 선고', '유죄'], [-130, '1심 선고', '무죄'], [-400, '1심 선고', '유죄']];
    const K = { 예정: 'upcoming', 유죄: 'guilty', 무죄: 'acquit', 확정: 'final', 절차: 'other' };
    return rows.map(([n, title, type], i) => ({ id: 's' + i, date: at(n), title, type, kind: K[type], detail: `샘플 사건 ${i + 1} · 샘플 특검`, meta: '서울중앙지법 형사합의부', links: [{ label: '관련 링크', href: '#timeline' }] }));
  }

  return { mount, sample, Dates, Group };
})();
