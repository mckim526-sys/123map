// 상세 주소·보기 주소 회귀 검사 — 지금 화면(v2)의 주소 해석(v2/js/route.js)을 실제 데이터로 시험
// (옛 화면 v1.html 보관본의 routing.js·timeline.js·trial-progress.js 검사는 맨 아래)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const Route = require('../v2/js/route.js');
const data = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'reader-data.js'), 'utf8') + ';this.people=persons;', data);
const people = data.people;
const plain = v => JSON.parse(JSON.stringify(v));

test('v2: every current person/case permalink resolves to that exact record', () => {
  for (const p of people) for (const r of p.records) {
    assert.deepEqual(plain(Route.person(`#person/${p.id}/${r.id}`, people)), { id: p.id, caseId: r.id, missingCase: false });
    assert.deepEqual(plain(Route.person(`#person/${encodeURIComponent(p.id)}/${encodeURIComponent(r.id)}`, people)),
      { id: p.id, caseId: r.id, missingCase: false });
  }
});

test('v2: malformed or missing defendants never fall back to a different person', () => {
  for (const hash of ['', '#person', '#person/', '#person/missing', '#person/%ZZ', '#wrong/yoon', '#person/yoon/yoon-main/extra', '#person/<img src=x>']) {
    assert.equal(Route.person(hash, people), null, hash);
  }
});

test('v2: a person link without a case or with a removed case opens that person\'s first record', () => {
  const first = people.find(p => p.id === 'yoon').records[0].id;
  assert.deepEqual(plain(Route.person('#person/yoon', people)), { id: 'yoon', caseId: first, missingCase: false });
  assert.deepEqual(plain(Route.person('#person/yoon/removed', people)), { id: 'yoon', caseId: first, missingCase: true });
});

test('v2: detail links switch to the map only from outside or from the night view', () => {
  const hash = '#person/yoon/yoon-main';
  // 지도 안에서 고른 인물: 보던 보기 그대로
  for (const now of ['map', 'list', 'timeline']) assert.equal(Route.plan(hash, people, now, false).view, null, now);
  // 처음 화면(clock.html)의 사진·선고 줄·공유 주소: 늘 관계도
  for (const now of ['list', 'timeline', 'night']) assert.equal(Route.plan(hash, people, now, true).view, 'map', now);
  assert.equal(Route.plan(hash, people, 'map', true).view, null);
  // '그날 밤' → '재판 기록 보기' → 뒤로 → 앞으로: 상세가 숨은 채 남지 않게 관계도로
  assert.equal(Route.plan(hash, people, 'night', false).view, 'map');
});

test('v2: view, home and unknown addresses', () => {
  for (const v of Route.VIEWS) {
    const r = Route.plan('#' + v, people, 'map', false);
    assert.deepEqual([r.person, r.view, r.home, r.unknown], [null, v, false, false], v);
  }
  for (const hash of ['', '#start']) assert.equal(Route.plan(hash, people, 'list', false).home, true, hash);
  for (const hash of ['#start', '#yoon', '#person/missing', '#nope']) {
    const r = Route.plan(hash, people, 'list', false);
    assert.deepEqual([r.person, r.view, r.unknown], [null, 'map', true], hash);
  }
});

test('v2: the app loads route.js before main.js', () => {
  const loader = fs.readFileSync(path.join(root, 'v2/js/loader.js'), 'utf8');
  assert.match(loader, /const modules = \[[^\]]*'js\/route\.js'/);
  assert.match(fs.readFileSync(path.join(root, 'v2/js/main.js'), 'utf8'), /Route\.plan\(location\.hash/);
});

// '지금 재판'(#now, 2026-11-30): 주소·탭·화면 모듈이 서로 맞는지 (MBC 판에서 옮긴 now.js·vtimeline.js)
test('v2: the now view has an address, tabs and its modules', () => {
  assert.ok(Route.VIEWS.includes('now'));
  const loader = fs.readFileSync(path.join(root, 'v2/js/loader.js'), 'utf8');
  const order = ['js/views/list.js', 'js/views/vtimeline.js', 'js/views/timeline.js', 'js/views/now.js'].map(m => loader.indexOf(`'${m}'`));
  assert.ok(order.every(i => i > 0), 'loader에 모듈이 빠짐');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'now.js는 list·timeline 다음 (main.js는 모듈 목록 뒤에 따로 불러옴)');
  assert.match(fs.readFileSync(path.join(root, 'v2/index.html'), 'utf8'), /data-view="now"[^]*id="nowPane"/);
  for (const page of ['clock.html', 'home-test.html', 'desk-test.html', 'clock-preview.html']) {
    assert.match(fs.readFileSync(path.join(root, page), 'utf8'), /<a href="#now" data-go="now">/, page);
  }
  assert.match(fs.readFileSync(path.join(root, 'clock-app.js'), 'utf8'), /\^#\(now\|map\|list\|timeline\|night\)\$/);
});

// ── 옛 화면(v1.html 보관본) ──
const { personRoute } = require('../routing.js');
test('v1: every current person/case permalink resolves to that exact record', () => {
  for (const p of people) for (const r of p.records) {
    assert.deepEqual(personRoute('#person/' + p.id + '/' + r.id, people), { id: p.id, caseId: r.id });
  }
});
test('v1: malformed or missing defendants never fall back to a different person', () => {
  for (const hash of ['', '#person/missing', '#person/%ZZ', '#wrong/yoon', '#person/yoon/yoon-main/extra']) {
    assert.equal(personRoute(hash, people), null);
  }
});
test('v1: a removed case link still opens the requested person', () => {
  assert.deepEqual(personRoute('#person/yoon/removed', people), { id: 'yoon', caseId: 'yoon-main' });
});
test('v1: a completed hearing today is history while an explicitly scheduled hearing remains upcoming', () => {
  const RealDate = Date;
  class Clock extends RealDate { constructor(...args) { super(...(args.length ? args : ['2026-11-11T16:00:00Z'])); } }
  const ctx = { Date: Clock, Intl, filter: 'all', document: { addEventListener() {} } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'timeline.js'), 'utf8') + ';this.events=timelineEvents;', ctx);
  const sample = [{ id: 'test', records: [
    { id: 'held', stages: [['공판 시작 · 선고 전', '법원', '2026.11.12']] },
    { id: 'planned', stages: [['선고 예정', '법원', '2026.11.12 예정']] },
    { id: 'future', stages: [['첫 공판', '법원', '2026.11.13']] },
  ] }];
  const events = ctx.events(sample);
  assert.equal(events.find(e => e.caseId === 'held').upcoming, false);
  assert.equal(events.find(e => e.caseId === 'planned').upcoming, true);
  assert.equal(events.find(e => e.caseId === 'future').upcoming, true);
});
test('v1: ending at appeal and ending at the Supreme Court stay distinct in progress', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(path.join(root, 'trial-progress.js'), 'utf8') + ';this.progress=trialProgress;', ctx);
  for (const stage of [2, 3]) assert.equal(ctx.progress({ progress: { stage, phase: 'final', label: '확정' } }).stage, stage);
});
