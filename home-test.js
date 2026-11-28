// 시험 페이지(home-test.html): 피고인 사진 벽(3D) 위에 가운데 문구(시안 4가지) · 두 사람 · 숫자 · 이번 주 법정 · 흐른 시간.
// 숫자와 일정은 모두 reader-data.js에서 계산합니다. 재판 지도(v2)는 clock-app.js가 같은 페이지 안에서 엽니다.
//  · 누를 수 있는 사진은 두 사람 카드뿐(사진 벽은 배경). 카드 · 이번 주 법정 줄(a[data-enter])을 누르면 관계도로 (카드 사진이 그 사람 원으로 날아감)
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const $ = s => document.querySelector(s);
  const byId = new Map(persons.map(p => [p.id, p]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = n => String(n).padStart(2, '0');
  const kst = new Date(Date.now() + 9 * 3600e3), ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '.');
  const TODAY = ymd(kst), WEEK_END = ymd(new Date(kst.getTime() + 6 * 86400e3));
  const dateOf = s => ((s && s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [''])[0];
  const timeOf = s => ((s && s[2] || '').match(/\b\d{1,2}:\d{2}\b/) || [''])[0];
  const stageName = i => (i === 2 ? '대법원' : i + 1 + '심');
  const md = d => { const [, m, dd] = d.split('.'); return `${+m}.${+dd}`; };
  const href = (p, r) => `#person/${encodeURIComponent(p.id)}${r ? '/' + encodeURIComponent(r.id) : ''}`;

  // ── 숫자 ── 선고: 1심 이상 선고(유죄·무죄 등)를 받은 사람 · 형 확정: 형이 확정된 사람(무죄 확정 제외) · 다가오는 선고: 오늘 이후 선고 일정(같은 날 같은 재판은 1건)
  const SENT = /징역|금고|벌금|무기|사형|집행유예|선고유예|자격정지/, ACQ = /무죄|공소기각|면소/;
  const judged = s => s && (SENT.test(s[0] || '') || ACQ.test(s[0] || '')) && !/예정|구형/.test(s[0] || '');
  function finalSentence(st, i) { // '상고 기각 · 원심 확정'처럼 형량이 없으면 앞 심급 판단으로
    const t = String(st[i][0] || '');
    if (SENT.test(t) || ACQ.test(t)) return t;
    for (let j = i - 1; j >= 0; j--) if (judged(st[j])) return String(st[j][0]);
    return t;
  }
  const sentenced = persons.filter(p => p.records.some(r => (r.stages || []).some(judged))).length;
  const finals = persons.filter(p => p.records.some(r => (r.stages || []).some((s, i) => {
    if (!/확정/.test(s[0] || '')) return false;
    const v = finalSentence(r.stages, i);
    return SENT.test(v) && !/^(전원 )?무죄/.test(v);
  }))).length;
  // 다가오는 선고: 같은 날 · 같은 사건(family) · 같은 심급의 피고인은 한 묶음
  const groups = new Map();
  persons.forEach(p => p.records.forEach(r => (r.stages || []).forEach((s, i) => {
    const d = dateOf(s);
    if (!d || d < TODAY || !/선고 예정/.test(s[0] || '')) return;
    const key = [d, r.family || r.id, i].join('|');
    const g = groups.get(key) || {d, i, r, time: timeOf(s), people: []};
    g.people.push({p, r}); groups.set(key, g);
  })));
  const upcoming = [...groups.values()].sort((a, b) => a.d.localeCompare(b.d) || (a.time || '99').localeCompare(b.time || '99'));

  // ── 가운데 문구 시안 ── {n}: 피고인 수 · {d}: 계엄 후 날수. 주소 ?c=1~4 또는 아래 가운데 버튼으로 바꿔 봄
  const DAYS = Math.floor((Date.now() - new Date('2024-12-03T22:27:00+09:00')) / 86400e3);
  const COPY = [
    {lines: ['법정에 선', '<b>{n}</b>명'], lead: '2024년 12월 3일 밤, 비상계엄이 선포됐다.'},
    {lines: ['그날 밤이', '법정에 섰다'], lead: '2024년 12월 3일 비상계엄 · 피고인 {n}명'},
    {lines: ['법정은', '어디까지 왔을까'], lead: '12·3 비상계엄 이후, 피고인 {n}명의 재판'},
    {lines: ['그날 밤 이후', '<b>{d}</b>일'], lead: '{n}명이 법정에 섰다.', days: true},
  ];
  const fill = t => t.replace('{n}', persons.length.toLocaleString('ko-KR')).replace('{d}', DAYS.toLocaleString('ko-KR'));
  function setCopy(k) {
    const c = COPY[k] || COPY[0], lines = c.lines.map(fill);
    const longest = Math.max(...lines.map(l => l.replace(/<[^>]+>/g, '').length));
    const title = $('#heroTitle');
    title.innerHTML = lines.map(l => `<span>${l}</span>`).join(' ');
    title.style.setProperty('--k', Math.max(.72, Math.min(1, 5.4 / longest)).toFixed(3)); // 긴 줄은 글자를 줄여 카드 사이에 맞춤
    $('#heroLead').textContent = fill(c.lead);
    document.body.classList.toggle('copy-days', !!c.days);
    document.querySelectorAll('#copySwitch button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
    try { const u = new URL(location.href); u.searchParams.set('c', k + 1); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch {}
  }
  $('#copySwitch').innerHTML = `<span>문구 시안</span>${COPY.map((c, i) => `<button type="button" data-copy="${i}" aria-pressed="false" title="${esc(c.lines.map(fill).join(' ').replace(/<[^>]+>/g, ''))}">${i + 1}</button>`).join('')}`;
  $('#copySwitch').addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) setCopy(+b.dataset.copy); });
  setCopy(Math.max(0, Math.min(COPY.length - 1, (+new URLSearchParams(location.search).get('c') || 1) - 1)));
  $('#stats').innerHTML = [
    ['선고', sentenced, '1심 이상 선고를 받은 사람'],
    ['형 확정', finals, '형이 확정된 사람'],
    ['다가오는 선고', upcoming.length, '오늘 이후 선고 일정 · 누르면 타임라인', '#timeline'],
  ].map(([label, n, title, link]) => `<div class="stat${link ? ' stat--next' : ''}" title="${esc(title)}"><dt>${link
    ? `<a class="stat__link" href="${link}">${esc(label)}</a>` : esc(label)}</dt><dd>${n}</dd></div>`).join('');

  // ── 두 사람 카드 ── 다음 선고(가장 가까운 '선고 예정')를 적고, 누르면 그 재판으로
  const FEAT = {yoon: {file: 'clock-yoon.jpg', pos: '50% 25%'}, keon: {file: 'clock-keon.jpg', pos: '50% 30%'}};
  document.querySelectorAll('[data-feat]').forEach(a => {
    const p = byId.get(a.dataset.feat); if (!p) return;
    const next = upcoming.find(g => g.people.some(v => v.p.id === p.id));
    const rec = next && next.people.find(v => v.p.id === p.id).r;
    if (rec) a.setAttribute('href', href(p, rec));
    a.setAttribute('aria-label', `${p.name} · ${next ? `다음 선고 ${md(next.d)} ${rec.label} ${stageName(next.i)} · ` : ''}관계도에서 보기`);
    a.innerHTML = `<img data-ghost src="assets/${esc(FEAT[p.id].file)}" alt="" style="object-position:${esc(FEAT[p.id].pos)}">
      <span class="feat__cap"><small>${esc(p.role)}</small><b>${esc(p.name)}</b>${next
        ? `<em><strong>다음 선고 ${md(next.d)}</strong> ${esc(rec.label)} ${stageName(next.i)}</em>` : `<em>사건 ${p.records.length}건</em>`}</span>`;
  });

  // ── 이번 주 법정 ── 앞으로 7일 안의 선고(없으면 가장 가까운 3건), 최대 3줄. 줄에 손을 올리면 모자이크에서 그 사람들이 밝아짐
  const near = upcoming.filter(g => g.d <= WEEK_END), rows = (near.length ? near : upcoming).slice(0, 3);
  const thisWeek = new Set(near.flatMap(g => g.people.map(v => v.p.id)));
  const WD = '일월화수목금토';
  const dday = d => { const n = Math.round((Date.parse(d.replace(/\./g, '-')) - Date.parse(TODAY.replace(/\./g, '-'))) / 86400e3); return n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`; };
  if (rows.length) {
    const box = $('#week');
    box.innerHTML = `<h2>${near.length ? '이번 주 법정' : '다가오는 선고'}</h2>
      <ol>${rows.map(g => {
        const lead = g.people.find(v => v.p.id === 'yoon') || g.people.find(v => v.p.id === 'keon') || g.people[0], n = g.people.length - 1;
        const [y, m, dd] = g.d.split('.'), wd = WD[new Date(Date.UTC(+y, +m - 1, +dd)).getUTCDay()];
        return `<li><a class="week__row" data-enter data-ids="${esc(g.people.map(v => v.p.id).join(' '))}" href="${href(lead.p, lead.r)}">
          <span class="week__date"><b>${m}.${dd}</b><small>${wd}</small></span>
          <span class="week__what"><b>${esc(lead.p.name)}${n ? ` 외 ${n}명` : ''}</b><small>${esc(g.r.label)} · ${stageName(g.i)}${g.time ? ` ${esc(g.time)}` : ''}</small></span>
          <span class="week__dday">${dday(g.d)}</span></a></li>`;
      }).join('')}</ol>`;
    box.hidden = false;
  }

  // ── 흐른 시간 (왼쪽 아래) ──
  const START = new Date('2024-12-03T22:27:00+09:00');
  const elapsed = $('#elapsed');
  function tick() {
    let s = Math.max(0, Math.floor((Date.now() - START) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    elapsed.innerHTML = `<b>${d.toLocaleString('ko-KR')}</b><i>일</i><span class="hms">${pad(h)}<em>:</em>${pad(m)}<em>:</em>${pad(sec)}</span>`;
    elapsed.setAttribute('aria-label', `${d}일 ${h}시간 ${m}분 지났습니다`);
  }
  tick(); setInterval(tick, 1000);

  // ── 모자이크 ── 화면을 꽉 채우는 칸 수만큼, 사진 있는 사람부터(순서는 이름과 무관하게 고정된 섞기). 두 사람은 카드에 있으므로 뺌
  const mosaic = $('#mosaic'), plane = $('#mosaicPlane');
  const seed = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  // 사진 있는 사람만 벽에 (사진 없는 칸은 글자 없는 어두운 칸으로, 벽 전체에 고르게 섞음)
  const order = persons.filter(p => !FEAT[p.id] && p.photo).sort((a, b) => seed(a.id) - seed(b.id));
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tile = (p, k, cols, rows, dark) => {
    const delay = reduce ? 0 : (seed(String(k)) % 900);
    const zf = (seed('z' + k) % 1000) / 1000;                       // 0(깊음)~1(앞)
    const dx = ((k % cols + .5) / cols - .5) * 2, dy = ((Math.floor(k / cols) + .5) / rows - .45) * 2;
    const dist = Math.hypot(dx / .8, dy / .9);
    const b = (.12 + .58 * smooth(.2, 1.05, dist)) * (.7 + .3 * zf) * dark;
    const st = `--d:${delay}ms;--z:${((zf - 1) * 90).toFixed(0)}px;--b:${b.toFixed(3)}`;
    if (!p) return `<span class="tile tile--blank" style="${st}"></span>`;
    const cls = `tile${p.photo ? '' : ' tile--none'}${thisWeek.has(p.id) ? ' is-week' : ''}`;
    const img = p.photo ? `<img src="assets/${esc(p.photoFile || p.id + '.jpg')}" alt="" decoding="async" style="object-position:${esc(p.photoPosition || '50% 25%')}">`
      : `<span class="tile__ini" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`;
    return `<span class="${cls}" data-id="${esc(p.id)}" style="${st}">${img}<span class="tile__name"><b>${esc(p.name)}</b><small>${esc(p.role || '')}</small></span></span>`;
  };
  let laid = '';
  function layout() {
    // 평면은 화면보다 12~14% 크게(기울여도 가장자리가 비지 않게)
    const W = document.documentElement.clientWidth * 1.12, H = innerHeight * 1.14;
    const target = W < 680 ? 70 : W < 1200 ? 88 : 100;
    const cols = Math.max(4, Math.round(W / target)), w = W / cols, rows = Math.ceil(H / (w * 1.22)) + 1;
    const key = cols + 'x' + rows; if (key === laid) return; laid = key;
    const dark = innerWidth <= 760 ? .7 : 1;
    plane.style.setProperty('--cols', cols);
    const n = cols * rows, slots = Array.from({length: n}, (_, k) => k).sort((a, b) => seed('s' + a) - seed('s' + b)); // 사진이 들어갈 칸을 고르게 흩음
    const at = new Map(slots.slice(0, order.length).map((k, i) => [k, order[i]]));
    plane.innerHTML = Array.from({length: n}, (_, k) => tile(at.get(k), k, cols, rows, dark)).join('');
  }
  layout();
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(layout, 150); });
  // 이번 주 법정 줄에 손을 올리면 그 재판 피고인 사진이 밝아짐
  const week = $('#week');
  const light = ids => { mosaic.classList.toggle('is-lighting', !!ids); mosaic.querySelectorAll('.tile.lit').forEach(x => x.classList.remove('lit')); (ids || []).forEach(id => mosaic.querySelector(`.tile[data-id="${CSS.escape(id)}"]`)?.classList.add('lit')); };
  week.addEventListener('pointerover', e => { const a = e.target.closest('.week__row'); light(a ? a.dataset.ids.split(' ') : null); });
  week.addEventListener('pointerleave', () => light(null));
  week.addEventListener('focusin', e => { const a = e.target.closest('.week__row'); if (a) light(a.dataset.ids.split(' ')); });
  week.addEventListener('focusout', () => light(null));
  addEventListener('clock:home', () => { light(null); scrollTo(0, 0); });

  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const root = document.documentElement.style; let raf = 0, mx = 0, my = 0;
    const apply = () => { raf = 0; root.setProperty('--mx', mx.toFixed(3)); root.setProperty('--my', my.toFixed(3)); };
    addEventListener('pointermove', e => {
      if (document.body.classList.contains('in-app')) return;
      mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1;
      if (!raf) raf = requestAnimationFrame(apply);
    }, {passive: true});
    document.documentElement.addEventListener('pointerleave', () => { mx = my = 0; if (!raf) raf = requestAnimationFrame(apply); });
    document.querySelectorAll('.feat').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', ((x - .5) * 16).toFixed(1) + 'deg'); card.style.setProperty('--rx', ((.5 - y) * 12).toFixed(1) + 'deg');
        card.style.setProperty('--gx', (x * 100).toFixed(0) + '%'); card.style.setProperty('--gy', (y * 100).toFixed(0) + '%');
      });
      card.addEventListener('pointerleave', () => ['--rx', '--ry'].forEach(v => card.style.setProperty(v, '0deg')));
    });
  }
})();
