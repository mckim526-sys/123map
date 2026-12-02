// 재판 데이터(reader-data.js)의 필수 항목·형태 검사
// 매일 밤 예약 작업이 데이터를 고치는데, 칸 하나만 빠져도(예: 인물의 agencies) 관계도·목록 전체가 뜨지 않을 수 있음.
// 화면이 기대하는 형태를 여기서 확인해 daily-check가 '회귀 검사 실패'로 바로 알리게 함.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'reader-data.js'), 'utf8')
  + ';this.d={persons,agencies,relations,catalogSources,others:typeof otherAgencies!=="undefined"?otherAgencies:[]};', ctx);
const { persons, agencies: specialCounsels, relations, catalogSources, others } = ctx.d;
// 사건을 맡은 기관 = 네 특검 + 특검이 맡지 않은 관련 사건의 기관(otherAgencies, 예: 창원지검 · 2026-12-02)
const agencies = [...specialCounsels, ...others];

const isStr = v => typeof v === 'string';
const isStrArr = v => Array.isArray(v) && v.every(isStr);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

test('top-level lists have the expected shape', () => {
  assert.ok(Array.isArray(persons) && persons.length > 0, 'persons 목록이 비었거나 배열이 아님');
  assert.ok(isStrArr(agencies) && agencies.length > 0, 'agencies(특검 목록)가 문자열 배열이 아님');
  assert.ok(Array.isArray(relations), 'relations가 배열이 아님');
  assert.ok(Array.isArray(catalogSources), 'catalogSources가 배열이 아님');
});

test('every person has an id, name, agencies and at least one record', () => {
  const ids = new Set();
  for (const p of persons) {
    const who = `${p && p.name}/${p && p.id}`;
    assert.ok(p && isStr(p.id) && p.id, `${who}: id 없음`);
    assert.ok(!ids.has(p.id), `${who}: id 중복`);
    ids.add(p.id);
    assert.ok(isStr(p.name) && p.name, `${who}: name 없음`);
    assert.ok(isStr(p.role), `${who}: role이 문자열이 아님`);
    assert.ok(isStrArr(p.agencies) && p.agencies.length, `${who}: agencies가 비었거나 문자열 배열이 아님`);
    for (const a of p.agencies) assert.ok(agencies.includes(a), `${who}: 목록에 없는 특검 '${a}'`);
    assert.ok(Array.isArray(p.records) && p.records.length, `${who}: records가 비었음`);
    const used = new Set(p.records.map(r => r && r.agency));
    for (const a of p.agencies) assert.ok(used.has(a), `${who}: agencies의 '${a}' 사건 기록이 없음`);
    for (const a of used) assert.ok(p.agencies.includes(a), `${who}: 기록의 특검 '${a}'가 agencies에 없음`);
  }
});

test('every record has the fields the detail view reads', () => {
  const ids = new Set(persons.map(p => p.id));
  for (const p of persons) {
    const seen = new Set();
    for (const r of p.records) {
      const where = `${p.name}/${r && r.id}`;
      assert.ok(r && isStr(r.id) && r.id, `${p.name}: 기록 id 없음`);
      assert.ok(!seen.has(r.id), `${where}: 같은 사람 안에서 기록 id 중복`);
      seen.add(r.id);
      for (const k of ['agency', 'title', 'label', 'status', 'note']) assert.ok(isStr(r[k]), `${where}: ${k}가 문자열이 아님`);
      assert.ok(r.title && r.label, `${where}: title·label이 비었음`);
      assert.ok(agencies.includes(r.agency), `${where}: 목록에 없는 특검 '${r.agency}'`);

      // 심급 세 칸: [결과, 재판부, 날짜] (재판부·날짜는 빈 칸 가능, 칸이 2개뿐인 것도 허용)
      assert.ok(Array.isArray(r.stages) && r.stages.length === 3, `${where}: stages는 심급 3칸이어야 함`);
      r.stages.forEach((s, i) => assert.ok(isStrArr(s) && s.length >= 2 && s.length <= 3,
        `${where}: ${i + 1}번째 심급 칸이 [결과, 재판부, 날짜] 문자열 배열이 아님`));

      // 혐의: 이름·기소 내용·심급별 판단 3칸
      assert.ok(Array.isArray(r.charges) && r.charges.length, `${where}: charges가 비었음`);
      r.charges.forEach((c, i) => {
        assert.ok(c && isStr(c.name) && c.name && isStr(c.act), `${where}: ${i + 1}번째 혐의의 name·act가 없음`);
        assert.ok(isStrArr(c.judgments) && c.judgments.length === 3, `${where}: '${c && c.name}' judgments는 문자열 3칸이어야 함`);
      });

      assert.ok(isStrArr(r.members) && r.members.includes(p.id), `${where}: members에 본인이 없음`);
      for (const m of r.members) assert.ok(ids.has(m), `${where}: members의 '${m}'는 없는 인물`);
      if (r.related !== undefined) {
        assert.ok(isStrArr(r.related), `${where}: related가 문자열 배열이 아님`);
        for (const m of r.related) assert.ok(ids.has(m), `${where}: related의 '${m}'는 없는 인물`);
      }
      if (r.family !== undefined) assert.ok(isStr(r.family) && r.family, `${where}: family가 빈 값`);

      assert.ok(Array.isArray(r.news), `${where}: news가 배열이 아님`);
      r.news.forEach((n, i) => assert.ok(n && isStr(n.title) && isStr(n.url) && DATE.test(n.date),
        `${where}: ${i + 1}번째 기사에 title·url·date(YYYY-MM-DD)가 없음`));

      // 심급 밖 일정: [내용, 재판부, '날짜 예정', 단계(1심·2심·환송심), ('case')]
      if (r.next !== undefined) {
        assert.ok(Array.isArray(r.next), `${where}: next가 배열이 아님`);
        r.next.forEach((n, i) => assert.ok(isStrArr(n) && n.length >= 3 && n.length <= 5,
          `${where}: ${i + 1}번째 next 일정이 [내용, 재판부, 날짜, 단계] 문자열 배열이 아님`));
      }
      if (r.progress !== undefined) {
        const pr = r.progress;
        assert.ok(pr && [1, 2, 3].includes(pr.stage) && ['ongoing', 'decided', 'final'].includes(pr.phase) && isStr(pr.label),
          `${where}: progress는 {stage 1~3, phase ongoing·decided·final, label}이어야 함`);
      }
      if (r.lastChecked !== undefined) assert.match(r.lastChecked, DATE, `${where}: lastChecked는 YYYY-MM-DD`);
    }
  }
});

test('relations name people who are in the data', () => {
  const names = new Set(persons.map(p => p.name));
  for (const rel of relations) {
    assert.ok(isStrArr(rel) && rel.length >= 3, `relations 항목 형태가 [이름, 이름, 관계]가 아님: ${JSON.stringify(rel)}`);
    assert.ok(names.has(rel[0]) && names.has(rel[1]), `relations에 없는 인물: ${rel.slice(0, 2).join(' · ')}`);
  }
});

// 화면 쪽 안전장치: 검사를 빠져나간 실수가 있어도 앱 전체가 멈추지 않게 stale.js가 형태를 보정함
test('stale.js repairs a broken record shape so the app can still start', () => {
  const broken = [
    { id: 'ok', name: '정상', role: '', agencies: ['내란특검'], records: [{ id: 'r1', agency: '내란특검', title: 't', label: 'l', status: '', note: '',
      stages: [['무기징역', '법원', '2026.01.01']], charges: [{ name: '혐의', act: '' }], members: ['ok'], news: [] }] },
    { id: 'no-agency', name: '특검 빠짐', records: [{ id: 'r2', title: 't', label: 'l', stages: [null, ['미도달', '']], members: ['no-agency'] }] },
    { id: 'no-records', name: '기록 없음', agencies: ['내란특검'] },
    null,
  ];
  const sandbox = { persons: broken, console: { warn() {} } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'stale.js'), 'utf8'), sandbox);
  const ps = sandbox.persons;
  const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg); // 샌드박스 배열은 다른 realm이라 JSON으로 비교
  same(ps.map(p => p.id), ['ok', 'no-agency'], '기록이 없는 인물·빈 값은 빼야 함');
  assert.equal(ps[0].records[0].stages.length, 3);
  same(ps[0].records[0].charges[0].judgments, ['', '', '']);
  same(ps[1].agencies, []);
  const r = ps[1].records[0];
  same(r.stages, [['', '', ''], ['미도달', ''], ['', '', '']]);
  same([r.charges, r.news, r.status, r.note, r.agency], [[], [], '', '', '']);
});
