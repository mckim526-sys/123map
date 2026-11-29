// 시험 페이지(desk-test.html): 책상 위 기록철 — 흩어진 인화 사진(배경) · 윤석열·김건희 사진 · 포고령 문서 · 손글씨 메모 · 재판 일정 · 흐른 시간 전자시계.
// 숫자와 일정은 reader-data.js에서 계산합니다. 재판 지도(v2)는 clock-app.js가 같은 페이지 안에서 엽니다.
//  · 누를 수 있는 것: 두 사람 사진(a[data-enter], 사진이 관계도 그 사람 원으로 날아감) · 재판 일정 줄(a[data-enter])
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const $ = s => document.querySelector(s);
  const byId = new Map(persons.map(p => [p.id, p]));
  const pad = n => String(n).padStart(2, '0');
  const kst = new Date(Date.now() + 9 * 3600e3), ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '.');
  const TODAY = ymd(kst), WEEK_END = ymd(new Date(kst.getTime() + 6 * 86400e3));
  const stageName = i => (i === 2 ? '대법원' : i + 1 + '심');
  const md = d => { const [, m, dd] = d.split('.'); return `${+m}.${+dd}`; };
  const href = (p, r) => `#person/${encodeURIComponent(p.id)}${r ? '/' + encodeURIComponent(r.id) : ''}`;
  const seed = s => [...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const rnd = k => (seed('r' + k) % 10000) / 10000;
  const FACE = {yoon: 'clock-yoon.jpg', keon: 'clock-keon.jpg'};
  const photo = p => FACE[p.id] ? 'assets/' + FACE[p.id] : p.photo ? 'assets/' + (p.photoFile || p.id + '.jpg') : '';

  // ── 다가오는 선고 ──
  const upcoming = Upcoming.groups(persons, TODAY); // 묶음(병합 선고 한 줄·같은 사람 한 번)·시각·정렬은 upcoming.js (세 처음 화면 공용)
  $('#count').textContent = persons.length.toLocaleString('ko-KR');

  // ── 두 사람 사진: 다음 선고(가장 가까운 '선고 예정') 재판으로 ──
  document.querySelectorAll('[data-feat]').forEach(a => {
    const p = byId.get(a.dataset.feat); if (!p) return;
    const next = upcoming.find(g => g.people.some(v => v.p.id === p.id));
    const rec = next && next.people.find(v => v.p.id === p.id).r;
    if (rec) a.setAttribute('href', href(p, rec));
    a.setAttribute('aria-label', `${p.name} · ${next ? `다음 선고 ${md(next.d)} ${rec.label} ${stageName(next.i)} · ` : ''}관계도에서 보기`);
    a.innerHTML = `<i class="clip" aria-hidden="true"></i><img data-ghost src="${photo(p)}" alt="" style="object-position:50% ${p.id === 'yoon' ? '22%' : '28%'}">
      <span class="fp__cap"><b>${esc(p.name)}</b>${next ? `<small>다음 선고 ${md(next.d)} · ${esc(rec.label)} ${stageName(next.i)}</small>` : ''}</span>`;
  });

  // ── 재판 일정: 앞으로 7일 안의 선고, 최대 3건 (없으면 '예정된 선고 없음') ──
  const WD = '일월화수목금토';
  const rows = upcoming.filter(g => g.d <= WEEK_END).slice(0, 3);
  $('#board').innerHTML = `<i class="clipb" aria-hidden="true"></i><h2>재판 일정</h2><p class="sub">앞으로 7일 · 선고 예정</p>
    <ol>${rows.map(g => {
      const lead = g.people.find(v => v.p.id === 'yoon') || g.people.find(v => v.p.id === 'keon') || g.people[0], n = g.people.length - 1;
      const [y, m, d] = g.d.split('.'), wd = WD[new Date(Date.UTC(+y, +m - 1, +d)).getUTCDay()];
      return `<li><a class="row" data-enter href="${href(lead.p, lead.r)}"><b>${+m}.${+d} (${wd})</b><span>${esc(lead.p.name)}${n ? ` 외 ${n}명` : ''}</span><small>${esc(g.r.label)} · ${stageName(g.i)} 선고${g.time ? ` · ${esc(g.time)}` : ''}</small></a></li>`;
    }).join('') || '<li class="none">예정된 선고 없음</li>'}</ol>`;

  // ── 전자시계: 2024-12-03 22:27(한국 시간)부터 흐른 시간 ──
  const START = Date.parse('2024-12-03T22:27:00+09:00'), clock = $('#elapsed');
  function tick() {
    let s = Math.max(0, Math.floor((Date.now() - START) / 1000));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    clock.innerHTML = `<span class="dg">${d}</span><span class="u">일</span><span class="dg t">${pad(h)}:${pad(m)}<em>:${pad(sec)}</em></span>`;
    clock.setAttribute('aria-label', `비상계엄 이후 ${d}일 ${h}시간 ${m}분`);
  }
  tick(); setInterval(tick, 1000);

  // ── 책상: 기록철 세 권(데이터의 실제 사건번호) · 흩어진 인화 사진 ──
  const nums = [...new Set(persons.flatMap(p => p.records.flatMap(r => (r.stages || []).map(s => ((s[1] || '').match(/\d{4}[가-힣]{1,3}\d+/) || [])[0]).filter(Boolean))))];
  const tags = [nums.find(n => /고합129$/.test(n)) || nums[0], nums.find(n => /노/.test(n)) || nums[1], nums.find(n => /도/.test(n)) || nums[2]].filter(Boolean);
  const FOLD = [[4, 46, -8], [60, 8, 6], [34, 60, -3]];
  const others = persons.filter(p => !FACE[p.id]).sort((a, b) => seed('m' + a.id) - seed('m' + b.id)).sort((a, b) => !!a.photo - !!b.photo); // 사진 없는 인화지는 아래쪽에
  const desk = $('#desk');
  // 인화 사진은 책상을 한 번 덮을 만큼만(화면 넓이 ÷ 사진 한 장 넓이) — 좁은 화면에서 사진 100여 장을 한꺼번에 받지 않게.
  // 위에 놓이는(사진 있는) 것부터 남기고, 화면을 돌리거나 창을 키워도 비지 않게 기기 화면 크기 기준. 자리(i)는 전체 순서 그대로
  const probe = document.createElement('figure'); probe.className = 'pr'; probe.style.visibility = 'hidden'; desk.append(probe);
  const pw = probe.offsetWidth || 90; probe.remove();
  const area = Math.max(innerWidth, screen.width || 0) * Math.max(innerHeight, screen.height || 0);
  const keep = Math.max(24, Math.min(others.length, Math.ceil(area / (pw * pw * 1.35) * 1.15)));
  desk.innerHTML = tags.map((t, i) => `<div class="folder" style="left:${FOLD[i][0]}%;top:${FOLD[i][1]}%;--r:${FOLD[i][2]}deg"><span>${esc(t)}</span></div>`).join('')
    + others.map((p, i) => i < others.length - keep ? '' : `<figure class="pr" style="left:${(-4 + rnd('x' + i) * 100).toFixed(1)}%;top:${(-5 + rnd('y' + i) * 100).toFixed(1)}%;--r:${((rnd('t' + i) - .5) * 40).toFixed(1)}deg">${photo(p) ? `<img src="${photo(p)}" alt="" loading="lazy" decoding="async" fetchpriority="low">` : '<span class="sil"></span>'}<figcaption>${esc(p.name)}</figcaption></figure>`).join('');

  addEventListener('clock:home', () => scrollTo(0, 0));
})();
