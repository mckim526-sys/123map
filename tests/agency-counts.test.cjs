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

test('people tried on other prosecutors’ indictments stay on the map', () => {
  // 2026-12-02 숫자를 맞추려고 지웠다가 되살린 사람들: 지도·상세 주소는 남기고 특검 칩 숫자에서만 뺌
  for (const id of ['park-jh', 'p125', 'p126']) assert.ok(Model.people.some(v => v.id === id), `${id}가 데이터에 없음`);
  // 박정훈 항명 사건: 군검찰이 기소했지만 해병대 특검이 넘겨받은 재판 → 특검 아래 두되 기소 주체 표시
  const park = Model.get('park-jh').records[0];
  assert.equal(park.agency, '해병대 특검');
  assert.equal(Model.byLabel(park), '군검찰 기소 · 특검이 넘겨받은 재판');
  // 창원 공천 사건(명태균·김영선·김태열): 창원지검이 기소하고 공소를 유지 → 특검 사건이 아니므로 맡은 기관을 창원지검으로
  for (const id of ['myung', 'p125', 'p126']) {
    const r = Model.get(id).records.find(x => x.label === '창원 공천 사건');
    assert.equal(r.agency, '창원지검', `${Model.get(id).name}: 창원 공천 사건이 특검 사건으로 표시됨`);
    assert.ok(Model.otherAgencies.includes(r.agency) && !Model.agencies.includes(r.agency));
  }
});
