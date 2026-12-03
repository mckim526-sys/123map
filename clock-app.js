// clock.html 안의 재판 지도: 처음엔 '흐른 시간 + 두 사람', 머리글의 보기(관계도·재판 목록·타임라인·그날 밤)나
// 인물 이름을 누르면 같은 페이지 안에서 v2 재판 지도를 엽니다. 머리글 왼쪽 흐른 시간을 누르면 처음 화면으로.
// 주소: clock.html (처음) · #map #list #timeline #night · #person/<id>/<caseId>
(function () {
  const frame = document.getElementById('appFrame');
  const loading = document.getElementById('appLoading'); // 관계도를 처음 불러오는 동안의 안내
  const loadingText = loading.querySelector('span');
  const retry = document.createElement('button');
  retry.type = 'button'; retry.textContent = '다시 시도'; retry.hidden = true;
  loading.append(retry);
  const version = new URL(document.currentScript.src).searchParams.get('v');
  const tools = document.querySelector('.appbar__tools');
  const isApp = h => /^#(now|map|list|timeline|night)$/.test(h) || /^#person\//.test(h);
  let frameHash = '', wasApp = false;
  let bootTimer = 0, failed = false, pendingDetailFocus = '';
  let entering = false;
  let openingCase = null;

  function showLoading(app) {
    const ready = !!frame.dataset.ready;
    // 지도 iframe에는 inert를 켜고 끄지 않음 — 휴대폰 사파리에서 iframe의 inert를 풀어도 안쪽 상세가 손가락을 받지 않는 일이 있어
    // (숨길 때는 [hidden] = visibility:hidden, 불러오는 동안은 안내 막(.app-loading)이 지도 자리를 덮음)
    loading.hidden = !app || ready;
    loading.classList.toggle('app-loading--failed', failed);
    const message = failed ? '재판 지도를 불러오지 못했습니다.' : openingCase ? '재판을 여는 중' : '재판 지도를 불러오는 중';
    if (loadingText.textContent !== message) loadingText.textContent = message;
    retry.hidden = !failed;
    tools.querySelector('button').disabled = !ready;
  }

  function failFrame() {
    if (frame.dataset.ready) return;
    clearTimeout(bootTimer); bootTimer = 0;
    failed = true;
    sync();
  }
  // 15초 제한은 독자가 지도를 보려고 들어온 때부터 잼 — 첫 화면에서 미리 불러오는 동안은 세지 않음
  // (미리 불러오기가 오래 걸린 뒤 들어오면 아직 불러오는 중인데 '불러오지 못했습니다'가 뜨던 문제)
  function armBootTimer() {
    if (bootTimer || failed || !frame.src || frame.dataset.ready || !isApp(location.hash)) return;
    bootTimer = setTimeout(failFrame, 15000);
  }

  function startFrame(hash, retrying = false) {
    clearTimeout(bootTimer); bootTimer = 0;
    delete frame.dataset.ready;
    failed = false;
    frameHash = hash;
    const url = new URL('v2/', location.href);
    if (version) url.searchParams.set('v', version);
    if (retrying) url.searchParams.set('retry', String(Date.now()));
    url.hash = hash;
    frame.src = url.href;
    showLoading(isApp(location.hash));
    armBootTimer();
  }
  retry.addEventListener('click', () => startFrame(location.hash, true));

  function closeFrameDialogs() {
    frame.contentDocument?.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  }

  function focusOpenedDetail() {
    if (entering || openingCase || !frame.dataset.ready || pendingDetailFocus !== location.hash) return;
    const title = frame.contentDocument?.querySelector('.has-detail #detail .case-card__title');
    if (!title) return;
    pendingDetailFocus = '';
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }

  // 사건 목록 위로 준비된 상세를 한 번에 펼칩니다.
  function revealCase() {
    const entry = openingCase;
    if (entry.animation) return;
    if (reduce) {
      openingCase = null;
      sync();
      return;
    }
    // 지도 iframe 자체에는 움직임(투명도 애니메이션)을 걸지 않음 — 걸면 그 뒤 휴대폰 상세 시트 위쪽이
    // 손가락·휠 스크롤을 받지 않아 '먹통'이 됨(2026-11-29 신고). 대신 바로 보이고, 위에 덮은 막이 짧게 걷힘
    entry.animation = { cancel() {} }; // 다시 불리지 않게 표시만
    openingCase = null;
    sync();
    const r = frame.getBoundingClientRect();
    const cover = document.createElement('div');
    cover.className = 'reveal-cover';
    cover.setAttribute('aria-hidden', 'true');
    Object.assign(cover.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    document.body.appendChild(cover);
    cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out' }).finished.then(() => cover.remove(), () => cover.remove());
  }

  function sync() {
    const h = location.hash, app = isApp(h);
    if (openingCase && (openingCase.href !== h || failed)) {
      openingCase.animation?.cancel();
      openingCase = null;
    }
    const showApp = app && !openingCase;
    document.body.classList.toggle('in-app', showApp);
    document.body.classList.toggle('is-opening-case', !!openingCase);
    frame.hidden = !showApp && !openingCase?.animation;
    tools.hidden = !showApp;
    showLoading(app);
    armBootTimer();
    if (pendingDetailFocus !== h) pendingDetailFocus = '';
    // 인물 주소일 때는 지도 안에서 지금 보는 보기를 표시 (처음엔 관계도)
    const enteringApp = app && !wasApp;
    if (!app && wasApp) { closeFrameDialogs(); setTimeout(prewarm, 600); }
    wasApp = app;
    // 바깥에서 인물 주소로 들어오면 지도 안이 관계도로 바뀌므로 탭도 관계도 (지도 안에서 고른 인물이면 보던 보기)
    const routed = app && frame.src && (h !== frameHash || enteringApp);
    const inner = frame.contentDocument && frame.contentDocument.querySelector('button[data-view].is-active');
    const view = !showApp ? 'home' : /^#person\//.test(h) ? (routed || !inner ? 'map' : inner.dataset.view) : h.slice(1);
    document.querySelectorAll('[data-go]').forEach(a => a.setAttribute('aria-current', a.dataset.go === view ? 'page' : 'false'));
    document.querySelectorAll('[data-app-search]').forEach(b => { b.hidden = view === 'night'; });
    if (!app) return;
    if (!frame.src) return startFrame(h);
    const w = frame.contentWindow;
    // 미리 불러오기가 아직 빈 문서에 머물러 있으면 load에서 현재 주소를 적용합니다.
    if (w.location.protocol === 'about:') return;
    // 바깥에서 들어온 주소: 인물 주소는 지도 안에서 관계도로 엶(ROUTE_FROM_PARENT). 처음 화면에서 같은 주소로 다시 들어와도 다시 적용
    if (h !== frameHash || enteringApp) {
      frameHash = h; w.ROUTE_FROM_PARENT = true;
      if (openingCase) w.MAP_SKIP_ANIM = true;
      // 주소를 바로 바꾸고 즉시 적용(비동기 hashchange를 기다리면 탭 표시가 옛 보기로 남음)
      if (w.location.hash !== h) w.history.replaceState(null, '', h);
      w.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    if (openingCase && frame.dataset.ready) revealCase();
    focusOpenedDetail();
  }
  // 이미지 등 나머지 리소스의 load를 기다리지 않고, 지도 조작을 풀기 전에 주소 추적을 연결합니다.
  addEventListener('123map:ready', event => {
    const w = event.detail;
    if (w !== frame.contentWindow || frame.dataset.ready) return;
    const follow = () => { const h = w.location.hash; if (isApp(location.hash) && isApp(h) && h !== location.hash) { frameHash = h; history.replaceState(null, '', h); sync(); } };
    w.addEventListener('hashchange', follow);
    const push = w.history.replaceState.bind(w.history); // v2는 replaceState로 주소를 바꿈
    w.history.replaceState = (...a) => { push(...a); follow(); };
    const pushS = w.history.pushState.bind(w.history);
    w.history.pushState = (...a) => { pushS(...a); follow(); };
    clearTimeout(bootTimer); bootTimer = 0;
    failed = false;
    frame.dataset.ready = '1';
    if (location.hash === frameHash) follow();
    sync();
    setTimeout(prewarm, 1200);
  });
  addEventListener('123map:error', event => { if (event.detail === frame.contentWindow) failFrame(); });
  // ── 처음 화면 → 관계도 전환 ──
  // 사진이 이동하는 동안 관계도도 함께 펼칩니다. 아직 로딩 중이면 안내를 바로 보여 줍니다.
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.65, 0, .35, 1)';
  const FADE_MS = 130, REVEAL_MS = 300;
  function portraitRect(id) {
    const doc = frame.contentDocument;
    const node = doc?.querySelector(`.node[data-id="${CSS.escape(id)}"] .node__dot`)?.getBoundingClientRect();
    if (node?.width) return node;
    // 휴대폰에서 재판 상세가 전체 높이로 열리면 관계도가 가려지므로 시트 안 인물 사진으로
    const sheet = doc?.querySelector('body.sheet-full #detail .profile .avatar')?.getBoundingClientRect();
    if (sheet?.width) return sheet;
    const mobile = doc?.querySelector('.ego-center .ego-center__ava')?.getBoundingClientRect();
    return mobile?.width ? mobile : null;
  }

  async function enterMap(href, row) {
    const id = decodeURIComponent(href.split('/')[1] || '');
    // 떠오를 사진: 시험판의 사진 카드나 선택한 인물 사진. 없으면 원형으로만
    const src = row.matches('.case-head') ? document.querySelector('.fig.on .fig-img') : row.querySelector('img[data-ghost]');
    const wrap = document.querySelector('.wrap');
    let ghost = null, gr = null;
    if (src) {
      // 사진 카드가 화면에 보이면 그 자리에서, 목록을 내려 봐서 안 보이면 누른 사건 줄 왼쪽에서 작은 사진으로 떠오름
      gr = (src.closest('.fig-photo') || src).getBoundingClientRect();
      if (gr.bottom < 56 + gr.height / 2 || gr.top > innerHeight - gr.height / 2) {
        const q = row.getBoundingClientRect(), z = 64;
        gr = { left: q.left + 12, top: q.top + (q.height - z) / 2, width: z, height: z };
      }
      ghost = src.cloneNode();
      ghost.src = src.currentSrc || src.src;
      ghost.className = 'fx-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { left: gr.left + 'px', top: gr.top + 'px', width: gr.width + 'px', height: gr.height + 'px', objectPosition: src.style.objectPosition });
      document.body.appendChild(ghost);
      ghost.animate([{ transform: 'none' }, { transform: 'scale(1.04)' }], { duration: FADE_MS, easing: EASE, fill: 'forwards' });
    }
    const fades = ['.wrap', '.cue', '.bg-credit', '.foot', '.backdrop'].map(q => document.querySelector(q)).filter(Boolean)
      .map(el => el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: el === wrap ? 'scale(.985)' : 'none' }], { duration: FADE_MS, easing: EASE, fill: 'forwards' }).finished);
    // 짧은 페이드와 재판 화면 로딩을 함께 진행합니다.
    await new Promise(resolve => requestAnimationFrame(resolve));
    // 지도 iframe 자체에는 clip-path·애니메이션을 걸지 않음(휴대폰에서 상세가 스크롤되지 않는 '먹통' 방지) — 지도 자리를 덮은 막을 나중에 걷음
    const fr0 = frame.getBoundingClientRect();
    const cover = document.createElement('div');
    cover.className = 'reveal-cover';
    cover.setAttribute('aria-hidden', 'true');
    Object.assign(cover.style, { left: fr0.left + 'px', top: fr0.top + 'px', width: fr0.width + 'px', height: fr0.height + 'px' });
    document.body.appendChild(cover);
    const dropCover = () => cover.isConnected && cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out' }).finished.then(() => cover.remove(), () => cover.remove());
    document.body.classList.add('fx-entering');
    try { frame.contentWindow.MAP_SKIP_ANIM = true; } catch {}
    location.hash = href;
    await Promise.all(fades);
    if (!frame.dataset.ready || location.hash !== href) { dropCover(); return; }
    const target = portraitRect(id);
    const fr = frame.getBoundingClientRect();
    const cx = target ? target.left + fr.left + target.width / 2 : innerWidth / 2;
    const cy = target ? target.top + fr.top + target.height / 2 : fr.top + fr.height / 2;
    const ox = cx - fr.left, oy = cy - fr.top, R = Math.hypot(Math.max(ox, fr.width - ox), Math.max(oy, fr.height - oy));
    document.body.classList.remove('fx-entering');
    // 덮은 막을 그 사람 자리에서 원으로 열어 걷음 (원래 지도에 걸던 원형 열림을 막에 거꾸로 — 막에는 가운데가 빈 원)
    //  막 안의 둥근 구멍(.reveal-hole, 큰 그림자로 둘레를 칠함)을 0에서 지도 전체 크기로 키움
    const hole = document.createElement('i');
    hole.className = 'reveal-hole';
    Object.assign(hole.style, { left: ox + 'px', top: oy + 'px' });
    cover.classList.add('is-holed');
    cover.appendChild(hole);
    const reveal = hole.animate([{ width: '0px', height: '0px' }, { width: 2 * R + 'px', height: 2 * R + 'px' }],
      { duration: REVEAL_MS, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' });
    reveal.finished.then(() => cover.remove(), () => cover.remove());
    if (ghost) {
      // 크기를 바꾸지 않고 transform(이동·확대)만: 사진을 정사각형으로 자른 뒤 원으로 줄어들며 그 사람 원에 내려앉음
      const size = target ? target.width : 64, side = Math.min(gr.width, gr.height);
      const k = size / side, top = (gr.height - side) * 0.3, bottom = gr.height - side - top;
      // transform 기준점은 사진 가운데 → 확대하면 정사각형 가운데도 k배로 밀리므로 그만큼 빼서 정확히 그 사람 원에 맞춤
      const off = top + side / 2 - gr.height / 2;
      const dx = cx - (gr.left + gr.width / 2), dy = cy - (gr.top + gr.height / 2) - off * k;
      ghost.getAnimations().forEach(a => a.cancel());
      await ghost.animate([
        { transform: 'translate(0, 0) scale(1.04)', clipPath: `inset(0px 0px 0px 0px round 10px)`, opacity: 1 },
        { offset: .35, clipPath: `inset(${top}px 0px ${bottom}px 0px round ${side / 2}px)` },
        { offset: .85, opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, clipPath: `inset(${top}px 0px ${bottom}px 0px round ${side / 2}px)`, opacity: 0 },
      ], { duration: REVEAL_MS, easing: EASE, fill: 'forwards' }).finished;
      ghost.remove();
    }
    await reveal.finished.catch(() => {});
  }
  // 사진을 골라 사건 목록이 펼쳐지면, 숨겨 둔 관계도에 그 사람을 미리 그려 둠 → 사건을 누를 땐 사건만 바뀌어 가벼움
  function prewarm(href) {
    if (isApp(location.hash) || !frame.dataset.ready) return;
    const a = document.querySelector('a.case-head'), w = frame.contentWindow;
    const h = typeof href === 'string' ? href : a && a.getAttribute('href');
    if (!h || !w.document.querySelector('#nodeLayer .node')) return; // 지도가 아직 준비 전이면 다음 기회에
    if (h === frameHash) return;
    frameHash = h; w.ROUTE_FROM_PARENT = true; w.MAP_SKIP_ANIM = true;
    w.history.replaceState(null, '', h); w.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  // 관계도(v2)는 첫 화면에서 자동으로 불러오지 않음 → 첫 화면만 보는 방문은 가볍게.
  // 머리글과 사건 링크를 누르거나 키보드 초점을 두면 미리 불러 둠
  const preload = () => { if (!frame.src) startFrame('#map'); };
  document.getElementById('stage').addEventListener('click', () => {
    if (openingCase) sync();
    preload();
    setTimeout(prewarm, 450); // 사건 목록이 펼쳐진 뒤 선택한 인물의 관계도를 준비합니다.
  });
  const INTENT = '[data-go]:not([data-home]), a[data-enter], a.case-head';
  ['touchstart', 'focusin'].forEach(t => document.addEventListener(t, e => { if (e.target.closest?.(INTENT)) preload(); }, { passive: true }));
  document.addEventListener('pointerover', e => {
    const link = e.target.closest?.('a[data-enter]');
    if (link && e.pointerType === 'mouse' && !link.contains(e.relatedTarget)) prewarm(link.getAttribute('href'));
  });
  if (/^#(yoon|keon)$/.test(location.hash)) preload(); // 사진을 고른 상태로 들어온 주소
  document.addEventListener('click', e => {
    const a = e.target.closest('a.case-head, a[data-enter]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    if (entering) { e.preventDefault(); return; }
    const listCase = a.matches('.clock-home a.case-head');
    if (openingCase && !listCase) {
      openingCase.animation?.cancel(); openingCase = null;
    }
    if (isApp(location.hash) && !openingCase) return;
    const href = a.getAttribute('href');
    if (e.detail === 0) pendingDetailFocus = href;
    if (listCase) {
      e.preventDefault();
      if (openingCase?.href === href) return;
      openingCase?.animation?.cancel();
      openingCase = { href };
      location.hash = href;
      return;
    }
    if (reduce) return;
    e.preventDefault();
    entering = true;
    enterMap(a.getAttribute('href'), a).catch(() => { if (location.hash !== a.getAttribute('href')) location.hash = a.getAttribute('href'); })
      .finally(() => { entering = false; document.body.classList.remove('fx-entering'); ['.wrap', '.cue', '.bg-credit', '.foot', '.backdrop'].forEach(q => document.querySelector(q)?.getAnimations().forEach(x => x.cancel())); document.querySelectorAll('.fx-ghost').forEach(g => g.remove()); focusOpenedDetail(); });
  }, true);

  document.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    if (e.target.closest('[data-home]')) { e.preventDefault(); if (location.hash) history.pushState(null, '', location.pathname + location.search); sync(); dispatchEvent(new Event('clock:home')); scrollTo(0, 0); return; }
    // 지도가 이미 열려 있으면 머리글 탭은 지도 안의 보기만 바꿈 (고른 인물·상세는 그대로)
    const go = e.target.closest('[data-go]');
    const innerTab = go && !frame.hidden && !openingCase && isApp(location.hash) && frame.contentDocument?.querySelector(`button[data-view="${go.dataset.go}"]`);
    if (innerTab) { e.preventDefault(); closeFrameDialogs(); innerTab.click(); sync(); return; }
    const sb = e.target.closest('[data-app-search]');
    // 사내판: 머리글의 검색 단추 말고 다른 곳을 누르면 지도 안 검색창을 닫음(검색어가 없을 때만, 지도 쪽에서 판단)
    if (!sb && frame.dataset.ready) { try { const w = frame.contentWindow; w.dispatchEvent(new w.CustomEvent('123map:search-close')); } catch {} }
    if (sb) {
      if (!frame.dataset.ready || !isApp(location.hash)) return;
      closeFrameDialogs();
      try { const w = frame.contentWindow; w.dispatchEvent(new w.CustomEvent('123map:search-toggle')); } catch {}
      return;
    }
    const b = e.target.closest('[data-app-btn]');
    if (b && frame.dataset.ready) {
      const doc = frame.contentDocument;
      const dialog = doc?.getElementById('sourcesDialog');
      if (!dialog || dialog.open) return;
      dialog.addEventListener('close', () => { if (isApp(location.hash) && document.activeElement === frame) b.focus(); }, { once: true });
      doc.getElementById(b.dataset.appBtn)?.click();
    }
  });
  // 초점이 지도 바깥(머리글 단추 등)에 있을 때도 Esc로 재판 상세를 닫음 — 지도 안 Esc 처리(main.js)로 넘김
  //  (출처 창을 닫으면 초점이 머리글 '출처' 단추로 돌아와, 그 뒤 Esc가 지도에 닿지 않던 문제)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !isApp(location.hash) || !frame.dataset.ready || frame.hidden || openingCase) return;
    if (document.querySelector('dialog[open]')) return;
    try {
      const w = frame.contentWindow;
      w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    } catch {}
  });
  // 지도 안 검색창이 열리고 닫힘 → 머리글 검색 단추 표시
  addEventListener('123map:search', e => document.querySelectorAll('[data-app-search]').forEach(b => b.setAttribute('aria-expanded', String(!!e.detail))));
  // 큰 흐른 시간이 보이는 동안은 머리글 시간을 숨김 (clock.css)
  const big = document.getElementById('elapsed');
  if (big && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => document.body.classList.toggle('hero-visible', e.isIntersecting), {rootMargin: '-56px 0px 0px 0px'}).observe(big);
  addEventListener('hashchange', sync);
  addEventListener('popstate', sync);
  sync();
})();
