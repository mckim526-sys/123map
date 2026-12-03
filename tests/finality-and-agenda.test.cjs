const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const elements = new Map();
const context = {
  APP_CONFIG: { ASSET_BASE: '../assets/' },
  document: {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, { addEventListener() {}, showModal() {} });
      return elements.get(selector);
    },
  },
};
const sources = ['reader-data.js', 'v2/js/util.js', 'v2/js/model.js', 'v2/js/progress.js', 'v2/js/views/detail.js', 'v2/js/views/list.js'];
const { Model, Progress, DetailView, ListView } = vm.runInNewContext(
  sources.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n') + '\n({ Model, Progress, DetailView, ListView });',
  context,
);
const getCase = (personId, recordId) => {
  const person = Model.get(personId);
  return [person, person.records.find(record => record.id === recordId)];
};

test('first-instance finality stays at the stage that ruled and retains its confirmation date', () => {
  for (const ids of [['p16', 'case77'], ['p77', 'case89']]) {
    const [person, record] = getCase(...ids);
    assert.equal(Progress.of(record).stage, 1);
    assert.equal(Progress.of(record).phase, 'final');
    const markup = DetailView.markup(person, record, 'all');
    const rows = markup.match(/<li class="verdict__item[^]*?<\/li>/g);
    assert.match(rows[0], /is-final[^]*1심[^]*2026\.09\.21[^]*확정일 <time>2026\.09\.29/);
    assert.match(rows[1], /is-skip[^]*항소 없음/);
    assert.doesNotMatch(rows[1], /2026\.09\.29/);

    DetailView.compare(person, record);
    const header = elements.get('#compareBody').innerHTML.match(/<th scope="col"><span>[^]*?<\/th>/g);
    assert.match(header[0], /1심[^]*확정일 2026\.09\.29/);
    assert.doesNotMatch(header[1], /2026\.09\.29/);
  }
});

test('a notice that no appeal was filed is not a charge ruling', () => {
  for (const ids of [['p98', 'case116'], ['p99', 'case118'], ['p127', 'case143']]) {
    const [person, record] = getCase(...ids);
    const markup = DetailView.markup(person, record, 'all');
    assert.match(markup, /class="charge__latest[^"]*">1심 /);
    assert.doesNotMatch(markup, /class="charge__latest[^"]*">2심 /);

    DetailView.compare(person, record);
    assert.match(elements.get('#compareBody').innerHTML, /<td class="is-pending" data-stage="2심">—<\/td>/);
  }
});

test('trial detail lists every defendant of the same trial, then separate trials, each linking to their own record', () => {
  // 구조만 검사(형량·날짜는 재판이 진행되면 바뀌므로 문구는 보지 않음)
  const [kim, kimMain] = getCase('kim', 'kim-main');
  const html = DetailView.markup(kim, kimMain, 'all');
  const box = html.match(/<section class="codefs"[^]*?<\/section>/)[0];
  const rows = box.match(/<(?:div|button) class="codef(?: [^"]*)?"[^>]*>/g);
  assert.equal(rows.length, Model.trialmates(kim, kimMain).size + 1);
  assert.match(rows[0], /^<div class="codef is-self"/);
  assert.match(box, /data-id="yoon" data-case-link="yoon-main"/);
  assert.doesNotMatch(box, /codef-sep/);

  const [yoon, yoonMain] = getCase('yoon', 'yoon-main');
  const yb = DetailView.markup(yoon, yoonMain, 'all').match(/<section class="codefs"[^]*?<\/section>/)[0];
  assert.match(yb, /같은 사건 · 별도 재판/);
  for (const id of Model.separateTrial(yoon, yoonMain)) assert.match(yb, new RegExp(`class="codef is-rel" data-id="${id}" data-case-link="`));

  const solo = Model.people.flatMap(p => p.records.map(r => [p, r]))
    .find(([p, r]) => !Model.trialmates(p, r).size && !Model.separateTrial(p, r).length);
  assert.doesNotMatch(DetailView.markup(solo[0], solo[1], 'all'), /class="codefs"/);
});

test('a remand judgment that was appealed again counts as the Supreme Court stage', () => {
  // 2심이 1심으로 돌려보낸 판결에 상고하면 대법원 단계 (이완규 안가 회동 위증, 2026-10-22 상고)
  const stages = [['공소기각', '', '2026.06.22'], ['공소기각 파기·환송', '', '2026.10.21'], ['피고인 상고 제기', '대법원', '2026.10.22']];
  assert.deepEqual(JSON.parse(JSON.stringify(Progress.of({ status: '2심 파기환송 · 피고인 상고', stages }))), { stage: 3, phase: 'ongoing', label: '대법원 · 상고심 단계' });
  assert.equal(Progress.of({ status: '대법원 파기환송', stages: [] }).phase, 'unknown');
  // 상고한 날짜는 '상고 2026.10.22'로 (대법원이 그날 무엇을 한 것처럼 읽히지 않게)
  const html = DetailView.markup({ id: 'x', name: '가', role: '', agencies: [], records: [] }, { id: 'r', agency: '', title: '', label: '', status: '2심 파기환송 · 피고인 상고', stages, charges: [], members: ['x'], news: [] }, 'all');
  assert.match(html, /대법원 <time>피고인 상고 2026\.10\.22<\/time>/);
});

test('list summary puts each person in exactly one outcome group', () => {
  // 가짜 기록으로 갈래 규칙을 시험 (실제 데이터는 재판이 진행되면 바뀜)
  const rec = (...stages) => ({ id: 'x', stages: [0, 1, 2].map(i => stages[i] || ['', '', '']), charges: [] });
  assert.equal(ListView.outcomeOf(rec(['1심 진행 중', '', '2027.01.10 선고 예정'])), 'pending');
  assert.equal(ListView.outcomeOf(rec(['징역 3년', '', '2026.05.01'])), 'guilty');
  assert.equal(ListView.outcomeOf(rec(['일부 유죄 · 징역 1년', '', '2026.05.01'])), 'guilty');
  assert.equal(ListView.outcomeOf(rec(['무죄', '', '2026.05.01'])), 'acquit');
  assert.equal(ListView.outcomeOf(rec(['징역 3년', '', '2026.05.01'], ['징역 2년', '', '2026.08.01'], ['일부 무죄 취지 파기환송', '', '2026.11.01'])), 'remand');
  const kinds = new Set(['pending', 'guilty', 'acquit', 'remand', 'final']);
  for (const p of Model.people) assert.ok(kinds.has(ListView.outcomeOf(p.records.find(r => r.family === 'main') || p.records[0])), p.id);
});

test('list summary counts trials once per family alongside people (2026-12-03)', () => {
  // 가짜 항목: 같은 family 공동피고인은 한 건, family 없이 같은 id를 쓰는 공동피고인도 한 건, 결과가 갈린 재판은 두 칸에
  //  '확정'은 피고인 전원이 확정된 재판만 — 일부만 확정된 재판(gifts)은 확정 아닌 피고인의 칸(유죄 선고)에만
  const e = (id, recs) => ({ person: { id }, records: recs.map(([rid, family]) => ({ id: rid, family })), kinds: recs.map(r => r[2]) });
  const t = ListView.tally([
    e('a', [['a-main', 'main', 'guilty'], ['a-solo', undefined, 'final']]),
    e('b', [['b-main', 'main', 'guilty'], ['b-gifts', 'gifts', 'final']]),
    e('c', [['c-main', 'main', 'acquit'], ['shared', undefined, 'pending']]),
    e('d', [['shared', undefined, 'pending'], ['d-gifts', 'gifts', 'guilty']]),
  ]);
  assert.deepEqual(['guilty', 'acquit', 'final', 'pending'].map(k => [t.people(k), t.trials(k)]), [[3, 2], [1, 1], [2, 1], [2, 1]]);
  assert.equal(t.trials('remand'), 0);
  assert.equal(t.totalTrials, 4); // main · a-solo · gifts · shared
});

// 일정 점검(scripts/agenda.js · daily-check.js)은 고정된 가짜 데이터로 시험 — 실제 데이터에 밀린 확인 항목을
// 정답으로 두면, 그 항목을 정상 반영하는 순간 검사가 실패해 매일 밤 '회귀 검사 실패' 이슈가 올라옴
const FIXTURE = path.join(__dirname, 'fixtures', 'agenda-data.js');

test('agenda sorts fixture records into result, appeal, overdue and upcoming checks', () => {
  const out = JSON.parse(execFileSync(process.execPath,
    [path.join(root, 'scripts/agenda.js'), '--json', '--evening', '--date', '2026-11-29', '--data', FIXTURE], { encoding: 'utf8' }));
  const rows = list => out[list].map(x => [x.date, x.label, x.text, x.people.map(v => v.name).join('·')].join(' | '));
  assert.deepEqual(rows('check'), ['2026-11-28 | 어제 선고 | 선고 예정 | 파하가', '2026-11-29 | 오늘 공판 | 공판 예정 | 파하가']);
  assert.deepEqual(rows('appeal'), ['2026-11-17 | 공동 사건 | 징역 1년 6개월·집행유예 2년 | 가나다·라마바', '2026-11-17 | 공동 사건 | 벌금 1천만 원 | 사아자']);
  assert.deepEqual(rows('overdue'), ['2026-11-20 | 지난 선고 | 선고 예정 | 파하가']);
  assert.deepEqual(rows('upcoming'), ['2026-12-02 | 다가오는 선고 | 결심공판 예정 | ', '2026-12-03 | 다가오는 선고 | 선고 예정 | 파하가']);
  assert.equal(out.upcoming[0].caseOnly, true);
  // 아침에 돌리면 오늘 예정분은 아직 열리기 전이라 결과 확인이 아니라 다가오는 일정
  const morning = JSON.parse(execFileSync(process.execPath,
    [path.join(root, 'scripts/agenda.js'), '--json', '--morning', '--date', '2026-11-29', '--data', FIXTURE], { encoding: 'utf8' }));
  assert.deepEqual(morning.check.map(x => x.label), ['어제 선고']);
  assert.ok(morning.upcoming.some(x => x.label === '오늘 공판'));
});

test('daily issue text keeps co-defendant outcomes separate and reports actual Korean run time', () => {
  const kstMinute = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const before = kstMinute();
  const report = execFileSync(process.execPath, [path.join(root, 'scripts/daily-check.js'), '--date', '2026-11-29', '--data', FIXTURE], { encoding: 'utf8' });
  const after = kstMinute();
  const date = report.match(/^([\d-]+ \d{2}:\d{2}) 자동 점검 \(한국 시간 · 조회 기준 2026-11-29\)/)?.[1];
  assert.ok(date && before <= date && date <= after, report);
  assert.match(report, /\*\*1심 징역 1년 6개월·집행유예 2년\*\*[^\n]*가나다·라마바 · 서울/);
  assert.match(report, /\*\*1심 벌금 1천만 원\*\*[^\n]*사아자 · 서울/);
  assert.doesNotMatch(report, /\*\*1심 징역 1년 6개월·집행유예 2년\*\*[^\n]*사아자/);
  assert.doesNotMatch(report, /차카타|확정/);
  assert.match(report, /지난 일정이 아직 '예정'으로 남음 \(1건\)/);
  assert.doesNotMatch(report, /회귀 검사 실패/);
});

test('daily check runs on the real data without errors', () => {
  const report = execFileSync(process.execPath, [path.join(root, 'scripts/daily-check.js'), '--tests-failed'], { encoding: 'utf8' });
  assert.match(report, /### ⚠️ 회귀 검사 실패/);
});
