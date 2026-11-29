// 캐시 무효화 값(?v=) 검사
// 처음 화면(clock.html 등)은 지도(v2) iframe 주소를 `v2/?v=<clock-app.js의 ?v>`로 만든다(clock-app.js startFrame).
// v2를 고치고 clock-app.js의 ?v를 그대로 두면, 브라우저가 예전 v2/index.html(예전 CSS·JS 주소)을 캐시에서 다시 써서
// 바뀐 화면이 안 보인다(2026-11-29 데스크톱 '인물·사건 연결 지도' 줄이 남아 보인 일). 그래서 clock-app.js의 ?v는
// v2 loader의 VERSION보다 오래되면 안 된다. 값은 'YYYYMMDD-HHMM' 꼴이라 문자열 비교가 곧 시간 비교.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const v2Version = read('v2/js/loader.js').match(/const VERSION = '([\d-]+)'/)[1];
const verOf = (html, file) => (html.match(new RegExp(file.replace('.', '\\.') + '\\?v=([\\d-]+)')) || [])[1];

test('pages that embed the map use a clock-app.js version at least as new as v2', () => {
  for (const page of ['clock.html', 'home-test.html', 'desk-test.html', 'clock-preview.html']) {
    const v = verOf(read(page), 'clock-app.js');
    assert.ok(v, `${page}: clock-app.js?v= 없음`);
    assert.ok(v >= v2Version, `${page}: clock-app.js?v=${v}가 v2 VERSION ${v2Version}보다 오래됨 — 지도 iframe이 예전 화면을 캐시에서 씀`);
  }
});

test('v2/index.html script and style versions match the loader VERSION', () => {
  const html = read('v2/index.html');
  for (const file of ['css/app.css', 'js/config.js', 'js/loader.js']) {
    assert.equal(verOf(html, file), v2Version, `v2/index.html ${file}?v=가 loader VERSION과 다름`);
  }
});

test('reader data and stale.js share one version on each page', () => {
  for (const page of ['clock.html', 'home-test.html', 'desk-test.html']) {
    const html = read(page);
    assert.equal(verOf(html, 'reader-data.js'), verOf(html, 'stale.js'), `${page}: reader-data.js와 stale.js의 ?v가 다름`);
  }
});
