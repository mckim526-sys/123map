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
const sources = ['reader-data.js', 'v2/js/util.js', 'v2/js/model.js', 'v2/js/progress.js', 'v2/js/views/detail.js'];
const { Model, Progress, DetailView } = vm.runInNewContext(
  sources.map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n') + '\n({ Model, Progress, DetailView });',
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

test('daily issue text keeps co-defendant outcomes separate and reports actual Korean run time', () => {
  const kstMinute = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const before = kstMinute();
  const report = execFileSync(process.execPath, [path.join(root, 'scripts/daily-check.js'), '--date', '2026-11-29'], { encoding: 'utf8' });
  const after = kstMinute();
  const date = report.match(/^([\d-]+ \d{2}:\d{2}) 자동 점검 \(한국 시간 · 조회 기준 2026-11-29\)/)?.[1];
  assert.ok(date && before <= date && date <= after, report);
  assert.match(report, /\*\*1심 징역 1년 6개월·집행유예 2년\*\*[^\n]*김오진·황승호 · 서울/);
  assert.match(report, /\*\*1심 벌금 1천만 원\*\*[^\n]*김태영 · 서울/);
  assert.doesNotMatch(report, /\*\*1심 징역 1년 6개월·집행유예 2년\*\*[^\n]*김태영/);
});
