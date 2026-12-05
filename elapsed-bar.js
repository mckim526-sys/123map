// 머리글 왼쪽: MBC 로고 + 아래 줄 '계엄 후 N일 hh:mm:ss' (clock.html · v2 공용). 누르면 처음 화면(clock.html)으로 갑니다.
// 쓰는 법: <a class="appbar__brand appbar__clock" data-elapsed href="…clock.html"></a>
(function () {
  const START = new Date('2024-12-03T22:27:00+09:00').getTime();
  const pad = n => String(n).padStart(2, '0');
  const els = [...document.querySelectorAll('[data-elapsed]')];
  if (!els.length) return;
  // 로고 주소는 이 파일(루트) 기준 → clock.html·v2 어디서 불러도 같은 그림
  const me = document.currentScript || document.querySelector('script[src*="elapsed-bar.js"]');
  const logo = new URL('assets/mbc-wordmark-white.png', me ? me.src : location.href).href;
  // 시간 줄 모양 (2026-11-29 다듬음): 흐르는 중임을 알리는 작은 빨간 점 · 'D+일수'는 밝고 굵게 · 시:분:초는 고정폭 숫자, 쌍점·초는 옅게
  //  화면별 CSS(clock.css·v2 app.css·시험판)에 같은 규칙을 네 번 두지 않으려고 여기서 한 번만 넣음 (보이기·숨기기는 각 CSS가 맡음 — 여기서 display는 건드리지 않음)
  if (!document.getElementById('elapsed-bar-style')) {
    const css = document.createElement('style');
    css.id = 'elapsed-bar-style';
    css.textContent = `
.appbar__clock .brand-time.bt { font-size: 11px; font-weight: 500; line-height: 16px; letter-spacing: .02em; color: #9aa0ab; font-variant-numeric: tabular-nums; white-space: nowrap; }
.appbar__clock .brand-time.bt .bt-dot { display: inline-block; width: 6px; height: 6px; margin: 0 6px 1px 1px; border-radius: 50%; background: #ff4d4f; vertical-align: middle; animation: bt-pulse 2.4s ease-out infinite; }
.appbar__clock .brand-time.bt .d { margin-left: 5px; font-size: 13px; font-weight: 700; letter-spacing: 0; color: #fff; }
.appbar__clock .brand-time.bt .bt-unit { margin: 0 7px 0 1px; }
.appbar__clock .brand-time.bt .t { font-style: normal; font-size: 12px; font-weight: 500; letter-spacing: .05em; color: #d5d9e0; }
.appbar__clock .brand-time.bt .t i { font-style: normal; margin: 0 1px; color: #6b7280; }
.appbar__clock .brand-time.bt .t .s { color: #9aa0ab; }
.appbar__clock:hover .brand-time.bt .t { color: #fff; }
@keyframes bt-pulse { 0% { box-shadow: 0 0 0 0 rgba(255, 77, 79, .55); } 70%, 100% { box-shadow: 0 0 0 5px rgba(255, 77, 79, 0); } }
@media (prefers-reduced-motion: reduce) { .appbar__clock .brand-time.bt .bt-dot { animation: none; } }`;
    document.head.appendChild(css);
  }
  // data-title이 있으면 로고 오른쪽에 제목(처음 화면 clock.html의 '12·3 재판 지도', 2026-12-03 사용자 요청 · 2026-12-06 사내판 표기로 · 놓는 자리는 clock.css)
  els.forEach(el => {
    const img = `<img class="brand-logo" src="${logo}" alt="MBC" width="118" height="34">`;
    const title = el.dataset.title;
    el.innerHTML = (title ? `<span class="brand-row">${img}<b class="brand-title"></b></span>` : img) + `<small class="brand-time bt"><i class="bt-dot" aria-hidden="true"></i>계엄 후<strong class="d"></strong><span class="bt-unit">일</span><em class="t"></em></small>`;
    if (title) el.querySelector('.brand-title').textContent = title;
  });
  function tick() {
    let s = Math.max(0, Math.floor((Date.now() - START) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    els.forEach(el => {
      el.querySelector('.d').textContent = d.toLocaleString('ko-KR');
      el.querySelector('.t').innerHTML = `${pad(h)}<i>:</i>${pad(m)}<i>:</i><span class="s">${pad(sec)}</span>`;
      el.setAttribute('aria-label', `MBC 12·3 재판 지도 · 비상계엄 이후 ${d}일 ${h}시간 ${m}분 · 처음 화면으로`);
    });
  }
  tick(); setInterval(tick, 1000);
})();
