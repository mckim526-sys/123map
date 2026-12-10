// stale.js(지난 '예정'을 화면에서 바꿈)와 upcoming.js(다가오는 선고 묶음)를 고정 날짜·가짜 데이터로 시험
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

// 한국 시간 2026-12-06 12:00으로 고정한 실행 환경
function run(file, persons, kst = '2026-12-06T12:00:00+09:00') {
  const fixed = Date.parse(kst);
  class FixedDate extends Date { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
  const ctx = {persons, Date: FixedDate, window: {}};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  return ctx;
}
const rec = over => Object.assign({id: 'r1', status: '', note: '', stages: [['판단 전', '', ''], ['판단 전', '', ''], ['판단 전', '', '']]}, over);

test('stale.js: past scheduled stage also updates status badge, progress and note of the same date', () => {
  const r = rec({
    status: '항소심 결심 · 12월 4일 선고 예정',
    note: '항소심은 12월 4일 오후 3시 선고 예정입니다.',
    progress: {stage: 2, phase: 'ongoing', label: '2심 · 선고 예정'},
    stages: [['징역 30년', '서울중앙지법', '2026.06.12'], ['선고 예정', '서울고법 형사1부', '2026.12.04 15:00 예정'], ['판단 전', '', '']],
  });
  run('stale.js', [{id: 'a', records: [r]}]);
  assert.equal(r.stages[1][0], '선고 결과 확인 중');
  assert.equal(r.stages[1][2], '2026.12.04 15:00');
  assert.equal(r.status, '항소심 결심 · 12월 4일 선고 결과 확인 중');
  assert.equal(r.note, '항소심은 12월 4일 오후 3시 선고 예정이었습니다.');
  assert.equal(r.progress.label, '2심 · 선고 결과 확인 중');
});

test('stale.js: today and future schedules stay; another month with the same day is untouched', () => {
  const r = rec({
    status: '1심 공판 진행 · 12월 6일 결심공판 예정, 11월 4일 증인신문',
    note: '11월 4일 공판이 열렸고 12월 24일 선고 예정입니다.',
    stages: [['결심공판 예정', '서울중앙지법', '2026.12.06 예정'], ['판단 전', '', ''], ['판단 전', '', '']],
    next: [['공판 예정', '서울중앙지법', '2026.12.24 예정']],
  });
  run('stale.js', [{id: 'a', records: [r]}]);
  assert.equal(r.stages[0][0], '결심공판 예정');            // 오늘 일정은 그대로
  assert.equal(r.status, '1심 공판 진행 · 12월 6일 결심공판 예정, 11월 4일 증인신문');
  assert.equal(r.note, '11월 4일 공판이 열렸고 12월 24일 선고 예정입니다.');
});

test("stale.js: '1월 2일' inside '11월 2일' is not treated as the same date", () => {
  const r = rec({
    status: '1심 · 11월 2일 공판준비기일 예정',
    stages: [['선고 예정', '서울중앙지법', '2026.01.02 예정'], ['판단 전', '', ''], ['판단 전', '', '']],
  });
  run('stale.js', [{id: 'a', records: [r]}]);
  assert.equal(r.stages[0][0], '선고 결과 확인 중');
  assert.equal(r.status, '1심 · 11월 2일 공판준비기일 예정');
});

// 2026-12-10 사용자 요청: 선고·결심이 아닌 보통 공판은 지나도 '결과 확인 중'이 아니라 '1심 재판 중' (따로 나올 결과가 없음)
test("stale.js: past routine hearings read as '재판 중' (stage) and '공판' (extra schedule), badge becomes '1심 재판 중'", () => {
  const r = rec({
    status: '1심 첫 공판 진행 · 12월 2일 다음 공판 예정',
    note: '12월 2일 공판 예정입니다.',
    stages: [['공판 예정', '서울중앙지법 형사합의27부 · 2025고합1566', '2026.11.30 14:10 예정'], ['미도달 확인 당시', '', ''], ['미도달 확인 당시', '', '']],
    next: [['다음 공판 예정', '서울중앙지법', '2026.12.02 10:10 예정', '1심'], ['공판 예정', '서울중앙지법', '2026.12.11 10:10 예정', '1심']],
  });
  run('stale.js', [{id: 'a', records: [r]}]);
  assert.equal(r.stages[0][0], '재판 중');
  assert.equal(r.stages[0].held, '공판');
  assert.equal(r.stages[0][2], '2026.11.30 14:10');
  assert.equal(r.stages[0].heldOn, '2026.12.02 10:10');  // 상세 화면의 심급 날짜는 가장 최근에 열린 공판
  assert.equal(r.next[0][0], '공판');                 // 지난 기일 기록: '다음'·'예정'을 뗌
  assert.equal(r.next[1][0], '공판 예정');            // 앞으로의 기일은 그대로
  assert.equal(r.status, '1심 재판 중');               // 지난 절차 조각('1심 첫 공판 진행')도 뺌
  assert.equal(r.note, '12월 2일 공판 예정이었습니다.');
});

test("stale.js: routine badge keeps unrelated facts; 결심·선고 keep '결과 확인 중'; progress label follows", () => {
  const a = rec({
    status: '구속 기소 · 12월 1일 두 번째 공판준비기일 예정',
    stages: [['두 번째 공판준비기일 예정', '서울중앙지법', '2026.12.01 예정'], ['판단 전', '', ''], ['판단 전', '', '']],
  });
  const b = rec({
    status: '1심 공판 진행 · 12월 3일 결심 예정',
    stages: [['공판 진행 · 결심 예정', '서울중앙지법', '2026.12.03 예정'], ['판단 전', '', ''], ['판단 전', '', '']],
  });
  const c = rec({
    status: '파기환송심 · 12월 4일 첫 공판 예정',
    progress: {stage: 2, phase: 'ongoing', label: '파기환송심 · 12월 4일 첫 공판 예정'},
    stages: [['징역 1년', '', '2025.01.01'], ['파기환송', '', '2026.06.01'], ['판단 전', '', '']],
    next: [['환송심 첫 공판 예정', '서울고법', '2026.12.04 예정', '환송심']],
  });
  run('stale.js', [{id: 'a', records: [a, b, c]}]);
  assert.equal(a.stages[0][0], '재판 중');
  assert.equal(a.status, '구속 기소 · 1심 재판 중');
  assert.equal(b.stages[0][0], '결과 확인 중');
  assert.equal(b.status, '1심 공판 진행 · 12월 3일 결심 결과 확인 중');
  assert.equal(c.next[0][0], '환송심 첫 공판');
  assert.equal(c.status, '파기환송심 재판 중');
  assert.equal(c.progress.label, '파기환송심 재판 중');
});

test('upcoming.js: merged appeal (2026노648) is one row, people are unique, times come from the court field and sort by minutes', () => {
  const stage = (court, date) => [['무기징역', '서울중앙지법', '2026.02.19'], ['선고 예정', court, date], ['판단 전', '', '']];
  const persons = [
    {id: 'yoon', records: [{id: 'main', family: 'main', label: '내란 본류', stages: stage('서울고법 형사12-1부 · 2026노648', '2027.01.26 예정')}]},
    {id: 'kim', records: [
      {id: 'main-k', family: 'main', label: '내란 본류', stages: stage('서울고법 형사12-1부 · 2026노648', '2027.01.26 예정')},
      {id: 'phone', family: 'phone', label: '비화폰', stages: stage('서울고법 형사12-1부 · 2026노648', '2027.01.26 예정')},
    ]},
    {id: 'a', records: [{id: 'x', family: 'x', label: '오후 사건', stages: [['선고 예정', '서울중앙지법 형사합의37-1부 · 15:00', '2027.01.20 예정'], ['판단 전', '', ''], ['판단 전', '', '']]}]},
    {id: 'b', records: [{id: 'y', family: 'y', label: '오전 사건', stages: [['선고 예정', '대법원 2부 · 오전 10시 15분', '2027.01.20 예정'], ['판단 전', '', ''], ['판단 전', '', '']]}]},
    {id: 'c', records: [{id: 'z', family: 'z', label: '이른 사건', stages: [['선고 예정', '서울중앙지법 · 2025고합1506', '2027.01.20 9:30 예정'], ['판단 전', '', ''], ['판단 전', '', '']]}]},
  ];
  const ctx = run('upcoming.js', persons);
  const g = ctx.window.Upcoming.groups(persons, '2026.12.06');
  const jan26 = g.filter(x => x.d === '2027.01.26');
  assert.equal(jan26.length, 1);
  assert.deepEqual(Array.from(jan26[0].people, v => v.p.id), ['yoon', 'kim']);
  const jan20 = g.filter(x => x.d === '2027.01.20');
  assert.deepEqual(Array.from(jan20, x => x.r.label), ['이른 사건', '오전 사건', '오후 사건']);
  assert.deepEqual(Array.from(jan20, x => x.time), ['9:30', '오전 10시 15분', '15:00']);
});

// 선고 당일: 시각이 적힌 일정은 그 시각 + 2시간이 지나면 '결과 확인 중' (시각이 없으면 그날은 그대로)
test('stale.js: today\'s timed schedule turns into result-pending two hours after its time', () => {
  const mk = () => [
    rec({ id: 'timed', status: '1심 결심 · 12월 4일 선고 예정', stages: [['선고 예정', '서울중앙지법 형사합의37-1부 · 15:00', '2026.12.04 예정'], ['판단 전', '', ''], ['판단 전', '', '']] }),
    rec({ id: 'korean', stages: [['징역 1년', '법원', '2026.06.01'], ['징역 1년', '법원', '2026.09.01'], ['선고 예정', '대법원 2부 · 오전 10시 15분', '2026.12.04 예정']] }),
    rec({ id: 'untimed', stages: [['선고 예정', '서울중앙지법', '2026.12.04 예정'], ['판단 전', '', ''], ['판단 전', '', '']] }),
  ];
  const early = mk(); run('stale.js', [{ id: 'a', records: early }], '2026-12-04T16:30:00+09:00');
  assert.equal(early[0].stages[0][0], '선고 예정'); // 15:00 + 2시간 전
  assert.equal(early[1].stages[2][0], '선고 결과 확인 중'); // 10:15 + 2시간 지남
  assert.equal(early[2].stages[0][0], '선고 예정'); // 시각 없음 → 그날은 그대로
  const late = mk(); run('stale.js', [{ id: 'a', records: late }], '2026-12-04T17:30:00+09:00');
  assert.equal(late[0].stages[0][0], '선고 결과 확인 중');
  assert.equal(late[0].status, '1심 결심 · 12월 4일 선고 결과 확인 중');
  assert.equal(late[2].stages[0][0], '선고 예정');
});
