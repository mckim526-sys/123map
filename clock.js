// 처음 화면: 비상계엄 선포 이후 흐른 시간과 윤석열·김건희의 대표 재판 링크.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const byId = new Map(persons.map(p => [p.id, p]));
  const START = new Date('2024-12-03T22:27:00+09:00');

  // ── 흐른 시간 ──
  const pad = n => String(n).padStart(2, '0');
  const elapsed = document.getElementById('elapsed');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const born = performance.now();
  function tick() {
    let s = Math.max(0, Math.floor((Date.now() - START) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60); s %= 60;
    // 처음 1.4초는 날수가 0부터 차오른다
    const t = reduce ? 1 : Math.min(1, (performance.now() - born) / 1400), shown = Math.round(d * (1 - Math.pow(1 - t, 3)));
    elapsed.innerHTML = `<span class="days"><b>${shown.toLocaleString('ko-KR')}</b><i>일</i></span><span class="hms">${pad(h)}<em>:</em>${pad(m)}<em>:</em><span class="sec">${pad(s)}</span></span><span class="minute" aria-hidden="true"><span style="width:${(s / 59 * 100).toFixed(1)}%"></span></span>`;
    if (t < 1) requestAnimationFrame(tick);
    elapsed.setAttribute('aria-label', `${d}일 ${h}시간 ${m}분 지났습니다`);
  }
  tick(); setInterval(tick, 1000);

  // ── 재판 데이터 도우미 ──
  const CASE_RANK = {'yoon-main': 0, 'yoon-drone': 1, 'yoon-obstruction': 2, 'keon-three': 0, 'keon-gifts': 1, 'case108': 2};
  const AGENCY_RANK = {'내란특검': 0, '종합특검': 1, '해병대 특검': 2, '김건희 특검': 3};
  function trialIds(p, r) {
    const ids = new Set(r.members || []);
    if (r.family) persons.forEach(v => { if (v.records.some(x => x.family === r.family)) ids.add(v.id); });
    ids.delete(p.id);
    return [p.id, ...ids];
  }
  const decided = s => s && s[0] && (/확정/.test(s[0]) || !/미확인|미도달|판단 전|대기|진행 중|확인 중|없음/.test(s[0]));
  // 확정 문구에 형량이 없으면('상고 기각 · 원심 확정') 앞 심급 형량으로 '○○ 확정' (v2/js/util.js finalVerdict와 같은 규칙)
  const SENTENCE = /징역|금고|벌금|무죄|공소기각|집행유예|선고유예|무기|사형|면소|자격정지|추징/;
  function finalVerdict(st, i) {
    const t = String((st[i] || [])[0] || '');
    if (!/확정/.test(t) || SENTENCE.test(t)) return {main: t, note: ''};
    for (let j = i - 1; j >= 0; j--) { const prev = String((st[j] || [])[0] || ''); if (SENTENCE.test(prev) && !/예정|미확인/.test(prev)) return {main: `${prev} 확정`, note: t}; }
    return {main: t, note: ''};
  }
  const planned = s => s && /예정/.test((s[0] || '') + (s[2] || ''));
  const tone = t => /예정/.test(t) ? 'next' : /확정/.test(t) ? 'final' : /무죄|공소기각/.test(t) ? 'acquit' : /징역|무기|벌금|사형|유죄|자격정지/.test(t) ? 'guilty' : 'muted';
  const stageName = i => (i === 2 ? '대법원' : i + 1 + '심');
  const shortDate = s => ((s && s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [''])[0];
  function headline(r) {
    const st = r.stages || [];
    const n = st.findIndex(planned);
    if (n >= 0) return {text: `${stageName(n)} ${st[n][0]}`, date: shortDate(st[n]), tone: 'next'};
    const last = st.map((s, i) => [s, i]).filter(([s]) => decided(s)).pop();
    if (last) { const f = finalVerdict(st, last[1]); return {text: f.note ? f.main : `${stageName(last[1])} ${f.main}`, date: shortDate(last[0]), tone: tone(f.main)}; }
    return {text: r.status || '진행 확인 중', date: '', tone: 'muted'};
  }
  const face = (p, cls) => p.photo
    ? `<img class="${cls}" src="assets/${esc(p.photoFile || p.id + '.jpg')}" alt="" style="object-position:${esc(p.photoPosition || '50% 25%')}">`
    : `<span class="${cls} initials" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`;
  const sorted = p => [...p.records].sort((a, b) => (CASE_RANK[a.id] ?? 9) - (CASE_RANK[b.id] ?? 9) || (AGENCY_RANK[a.agency] ?? 9) - (AGENCY_RANK[b.agency] ?? 9) || trialIds(p, b).length - trialIds(p, a).length);
  const caseHref = (p, r) => `#person/${encodeURIComponent(p.id)}/${encodeURIComponent(r.id)}`;
  const representative = p => p.records.find(r => r.family === 'main') || p.records[0];

  // ── 가운데 두 사람 ── (사진 교체: file·위치·출처 표기)
  const FIG_PHOTO = {yoon: {file: 'clock-yoon', pos: '50% 25%', credit: ''}, keon: {file: 'clock-keon', pos: '50% 35%', credit: ''}};
  const figFace = p => { const o = FIG_PHOTO[p.id]; return o ? `<span class="fig-photo"><picture><source srcset="assets/${esc(o.file)}.webp" type="image/webp"><img class="fig-img" data-ghost src="assets/${esc(o.file)}.jpg" alt="${esc(p.name)}" style="object-position:${esc(o.pos)}"></picture>${o.credit ? `<span class="fig-credit">${esc(o.credit)}</span>` : ''}</span>` : `<span class="fig-photo">${face(p, 'fig-img')}</span>`; };
  const stage = document.getElementById('stage'), list = document.getElementById('cases');
  const FIGS = ['yoon', 'keon'].map(id => byId.get(id));
  stage.innerHTML = FIGS.map(p => {
    const label = `<small>${esc(p.role)}</small><b>${esc(p.name)}</b>`;
    if (list) return `<button type="button" class="fig" data-fig="${p.id}" aria-pressed="false" aria-controls="cases">
      ${figFace(p)}<span class="fig-label">${label}<em>사건 ${p.records.length}건 보기 <i aria-hidden="true">→</i></em></span>
    </button>`;
    const record = representative(p);
    return `<a class="fig" data-fig="${p.id}" data-enter href="${caseHref(p, record)}" aria-label="${esc(`${p.name} · ${record.title} 재판 상세 보기`)}">
      ${figFace(p)}<span class="fig-label">${label}<em><span>${esc(record.title)}</span><i aria-hidden="true">→</i></em></span>
    </a>`;
  }).join('');
  if (!reduce && matchMedia('(hover: hover)').matches) {
    document.addEventListener('mousemove', e => {
      if (document.body.classList.contains('picked')) return;
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      stage.style.setProperty('--px', (x * 10).toFixed(1) + 'px'); stage.style.setProperty('--py', (y * 8).toFixed(1) + 'px');
    });
  }
  // 신문 1면 미리보기는 사진을 고른 뒤 사건 목록을 펼치는 흐름을 사용합니다.
  function setupPreviewList() {
    let current = null;
    function renderCases() {
      stage.querySelectorAll('.fig').forEach(b => { const on = b.dataset.fig === current; b.classList.toggle('on', on); b.classList.toggle('off', !!current && !on); b.setAttribute('aria-pressed', String(on)); });
      document.body.classList.toggle('picked', !!current);
      if (!current) { list.innerHTML = ''; return; }
      const p = byId.get(current);
      list.innerHTML = `<h2 class="cases-title">${esc(p.name)}의 사건 <span class="badge">${p.records.length}건</span><small>사건을 누르면 관계도에서 재판 상세가 열립니다</small></h2>
          <ol>${sorted(p).map((r, i) => { const h = headline(r), n = trialIds(p, r).length; return `
            <li class="case" style="--i:${i}">
              <a class="case-head" href="${caseHref(p, r)}">
                <span class="case-no">${pad(i + 1)}</span>
                <span class="case-main"><b>${esc(r.label)}</b><small>${esc(r.agency)}${n > 1 ? ` · 피고인 ${n}명` : ''}</small></span>
                <span class="case-now ${h.tone}">${esc(h.text)}${h.date ? `<small>${esc(h.date)}</small>` : ''}</span>
                <span class="chev" aria-hidden="true">→</span>
              </a>
            </li>`; }).join('')}</ol>`;
    }
    stage.addEventListener('click', e => {
      const b = e.target.closest('.fig'); if (!b) return;
      current = current === b.dataset.fig ? null : b.dataset.fig; renderCases();
      history.replaceState(null, '', current ? '#' + current : location.pathname + location.search);
      // 사진을 고르면 큰 시간·문장이 접혀 화면 구성이 바뀜 → 스크롤 위치를 새로 맞춰야 사건 목록 위쪽이 머리글(56px)에 가리지 않음
      //  · 넓은 화면: 맨 위로(사진과 사건 목록이 처음부터 보임)
      //  · 좁은 화면: 고른 사진 줄을 머리글 바로 아래로 — 사진 카드가 줄어드는 움직임(0.5초)이 끝난 뒤 실제 위치로 계산
      const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if (current && matchMedia('(max-width: 900px)').matches) {
        window.scrollTo({top: 0, behavior: 'auto'});
        setTimeout(() => window.scrollTo({top: Math.max(0, stage.getBoundingClientRect().top + scrollY - 56 - 12), behavior: smooth}), 560);
      } else window.scrollTo({top: 0, behavior: smooth});
    });
    // 머리글 '12·3 재판 지도'·'처음'을 누르면 언제나 같은 처음 화면(사진 선택 해제)으로 (clock-app.js가 보냄)
    addEventListener('clock:home', () => { current = null; renderCases(); });
    // #yoon 으로 시작 상태 복원 (예전 주소 #yoon/<사건>도 사건 목록까지)
    function restoreHomeFigure() {
      if (/^#(?:map|list|timeline|night)$|^#person\//.test(location.hash)) return;
      let id = '';
      try { id = decodeURIComponent(location.hash.slice(1).split('/')[0]); } catch {}
      current = FIGS.some(p => p.id === id) ? id : null;
      renderCases();
    }
    addEventListener('hashchange', restoreHomeFigure);
    restoreHomeFigure();
  }

  if (list) setupPreviewList();
  else {
    // 예전에 공유한 사진 주소도 해당 인물의 재판으로 이어지게 합니다.
    function restorePhotoLink() {
      const legacy = /^#(yoon|keon)(?:\/([^/]+))?$/.exec(location.hash);
      if (!legacy) return;
      const p = byId.get(legacy[1]);
      const record = p.records.find(r => encodeURIComponent(r.id) === legacy[2]) || representative(p);
      history.replaceState(history.state, '', caseHref(p, record));
    }
    addEventListener('hashchange', restorePhotoLink);
    restorePhotoLink();
  }

  // ── 다가오는 선고 ── 앞으로 7일 안의 '선고 예정'(없으면 가장 가까운 3건). 같은 날 같은 사건의 피고인은 한 줄로
  (function renderWeek() {
    const box = document.getElementById('week'); if (!box) return;
    const kst = new Date(Date.now() + 9 * 3600e3), ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '.');
    const today = ymd(kst), limit = ymd(new Date(kst.getTime() + 6 * 86400e3));
    const groups = new Map();
    persons.forEach(p => p.records.forEach(r => (r.stages || []).forEach((s, i) => {
      const d = ((s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [])[0];
      if (!d || d < today || !/선고 예정/.test(s[0] || '')) return;
      const family = i === 1 && /\b2026노648\b/.test(s[1]) ? 'main' : r.family || r.id;
      const key = [d, family, i].join('|');
      const g = groups.get(key) || { d, i, r, time: ((s[2] || '').match(/\b\d{1,2}:\d{2}\b/) || [''])[0], court: s[1] || '', people: [] };
      if (!g.people.some(v => v.p.id === p.id)) g.people.push({ p, r });
      groups.set(key, g);
    })));
    const all = [...groups.values()].sort((a, b) => a.d.localeCompare(b.d) || (a.time || '99').localeCompare(b.time || '99'));
    if (!all.length) return;
    const near = all.filter(g => g.d <= limit);
    const list = (near.length ? near : all).slice(0, 3), rest = (near.length ? near.length : 0) - list.length;
    const WD = '일월화수목금토';
    const dday = d => { const n = Math.round((Date.parse(d.replace(/\./g, '-')) - Date.parse(today.replace(/\./g, '-'))) / 86400e3); return n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`; };
    box.innerHTML = `
      <header class="week__head"><h2>다가오는 선고${near.length ? '<small>앞으로 7일</small>' : ''}</h2><a href="#timeline">일정 전체 <i aria-hidden="true">→</i></a></header>
      <ol>${list.map(g => {
        const lead = g.people.find(v => v.p.id === 'yoon') || g.people[0], n = g.people.length - 1;
        const [, m, dd] = g.d.split('.'), wd = WD[new Date(Date.UTC(+g.d.slice(0, 4), +m - 1, +dd)).getUTCDay()]; // 날짜만으로 요일 (시간대 영향 없음)
        return `<li><a class="week__row" data-enter href="${caseHref(lead.p, lead.r)}">
          <span class="week__date"><b>${+m}.${dd}</b><small>${wd}</small></span>
          <span class="week__what"><b>${esc(lead.p.name)}${n ? ` <em>외 ${n}명</em>` : ''}</b><small>${esc(g.r.label)} · ${stageName(g.i)}${g.time ? ` ${esc(g.time)}` : ''}</small></span>
          <span class="week__dday">${dday(g.d)}</span></a></li>`;
      }).join('')}</ol>
      ${rest > 0 ? `<p class="week__more">이번 주 ${rest}건 더 · <a href="#timeline">일정에서 보기</a></p>` : ''}`;
    box.hidden = false;
  })();
})();
