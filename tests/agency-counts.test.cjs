// 특검별 인원 검사 (2026-12-02)
// 특검 칩·'출처·보도' 창의 숫자는 '그 특검이 기소한 사람'만 센다. 다른 기관이 기소한 재판은 기록에 indictedBy(기소한 기관)와
// heldBy(지금 공소를 유지하는 쪽: '특검' | '검찰')를 적어 지도에는 함께 두되 숫자에서는 뺀다. 숫자를 맞추려고 인물을 지우지 않는다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const src = ['reader-data.js', 'v2/js/model.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const { Model } = vm.runInNewContext(`${src}\n({ Model });`, {});

test('records name the prosecuting body only with both fields', () => {
  for (const p of Model.people) for (const r of p.records) {
    if (r.heldBy !== undefined) assert.ok(r.indictedBy, `${p.name} · ${r.label}: heldBy만 있고 indictedBy가 없음`);
    if (r.indictedBy === undefined) continue;
    assert.equal(typeof r.indictedBy, 'string', `${p.name} · ${r.label}`);
    assert.ok(r.indictedBy.trim(), `${p.name} · ${r.label}: indictedBy가 비어 있음`);
    assert.ok(['특검', '검찰'].includes(r.heldBy), `${p.name} · ${r.label}: heldBy는 '특검' 또는 '검찰'`);
  }
});

// 특검 발표 인원(법인 제외)과 사이트의 '특검 기소' 인원이 같아야 하는 특검
// 내란특검은 출범 전 검찰·군검찰 기소를 넘겨받은 재판에 아직 indictedBy를 적지 않아 여기서 빼 둠
const CHECKED = ['김건희 특검', '해병대 특검', '종합특검'];
test('special-counsel chips match the announced number of indicted people', () => {
  for (const a of CHECKED) {
    const [announced, , corporations = 0] = Model.AGENCY_TOTALS[a];
    assert.equal(Model.agencyCount(a).indicted, announced - corporations, `${a}: 발표 ${announced}명(법인 ${corporations}곳) ≠ 사이트 특검 기소 ${Model.agencyCount(a).indicted}명`);
  }
});

test('trials the special counsel took over stay on the map with their prosecuting body', () => {
  // 박정훈 항명 사건: 군검찰이 기소했지만 해병대 특검이 넘겨받은 재판 → 특검 아래 두되 기소 주체 표시, 칩 숫자에서는 뺌
  const park = Model.people.find(v => v.id === 'park-jh');
  assert.ok(park, '박정훈(park-jh)이 데이터에 없음');
  assert.equal(park.records[0].agency, '해병대 특검');
  assert.equal(Model.byLabel(park.records[0]), '군검찰 기소 · 특검이 넘겨받은 재판');
  // 특검이 맡지 않은 사건(검찰 기소·공소 유지)은 수록하지 않음 — 2026-12-02 창원 공천 사건(명태균·김영선·김태열) 사용자 결정으로 뺌
  for (const p of Model.people) for (const r of p.records) assert.ok(Model.agencies.includes(r.agency), `${p.name} · ${r.label}: 특검이 아닌 '${r.agency}'`);
});

test('people left out of a chip number are named in the explanation (2026-12-04)', () => {
  // 해병대 특검 칩은 33명인데 목록에는 박정훈까지 34명이 나옴 → 칩·출처 창 설명이 이름을 대고 이유를 알려야 함
  const c = Model.agencyCount('해병대 특검');
  assert.equal(c.total - c.indicted, c.others.length);
  assert.deepEqual([...c.others].map(o => o.name), ['박정훈']); // vm 안에서 만든 배열이라 이쪽 배열로 바꿔 비교
  assert.equal(Model.othersPhrase(c.others), '박정훈은 군검찰이 기소한 재판이라');
});
