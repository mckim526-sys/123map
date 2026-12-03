const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadTimeline(today = '2026.11.15') {
  const clicks = [];
  const pane = { addEventListener(type, listener) { if (type === 'click') clicks.push(listener); }, classList: { toggle() {} } };
  const context = {
    $: selector => selector === '#timelinePane' ? pane : null,
    isMobile: () => false,
    innerHeight: 1000, // 데스크톱 기본 높이(칸마다 일정 3개까지)
    todaySeoul: () => today,
    dropMemo: value => value,
    esc: value => value,
    avatar: () => '',
    VTimeline: { mount() {} }, // 세로형 타임라인(기본 보기, 2026-11-30 사내판과 같게)은 화면이 필요해 여기서는 그리지 않음
  };
  const timeline = fs.readFileSync(path.join(__dirname, '../v2/js/views/timeline.js'), 'utf8');
  vm.runInNewContext(`${timeline}\nthis.view = TimelineView;`, context);
  const click = dataset => clicks[0]({ target: { closest: () => ({ dataset, hasAttribute: () => false }) } });
  const list = () => click({ tlMode: 'list' }); // 카드 목록(검사용 — 화면의 보기 전환은 타임라인·달력)
  const calendar = () => click({ tlMode: 'cal' });
  const pickKind = kind => click({ tlKind: kind });
  return { view: context.view, pane, list, calendar, pickKind };
}

const articles = pane => pane.innerHTML.match(/<article\b[^]*?<\/article>/g) || [];

test('timeline distinguishes mixed outcomes from acquittals and other proceedings', () => {
  const { view, pane, calendar } = loadTimeline();
  calendar();

  const outcomes = [
    ['그림 제공 무죄 / 정치자금 징역 6개월·집행유예 1년', 'mixed', '일부 유죄'],
    ['벌금 1천만 원 / 나머지 무죄', 'mixed', '일부 유죄'],
    ['징역 6개월 / 일부 공소기각', 'mixed', '일부 유죄'],
    ['무죄·공소기각', 'acquit', '공소기각'],
    ['무죄', 'acquit', '무죄'],
    ['공소기각 파기·환송', 'remand', '파기환송'],
    ['징역 7년 확정', 'final', '확정'],
    ['유죄 여부 미확인 · 항소 제기', 'other', '절차'],
    ['미확정', 'other', '절차'],
    ['확정 여부 대조 중', 'other', '절차'],
    ['선고 예정', 'upcoming'],
  ];
  const records = outcomes.map(([text], index) => ({
    id: String(index),
    stages: [[text, '법원', `2026.11.${String(index + 1).padStart(2, '0')}`]],
  }));
  view.render([{ id: 'defendant', name: '피고인', records }], 'all');

  for (const [text, kind, label] of outcomes) {
    assert.ok(pane.innerHTML.includes(`cal-ev--${kind}`), text);
    const badge = label ? `<span class="kind kind--${kind}">${label}</span>` : '';
    assert.ok(pane.innerHTML.includes(`<p class="tl-item__result">${badge}${text}</p>`), text);
  }
});

test('timeline includes dated finality after a withdrawal or no appeal, without a higher-court verdict', () => {
  const { view, pane, list } = loadTimeline();
  view.render([{ id: 'defendant', name: '피고인', records: [
    { id: 'withdrawal', label: '항명 사건', status: '항소 취하로 1심 무죄 확정', stages: [
      ['전부 무죄', '군사법원', '2025.01.09'], ['항소 취하', '본안 선고 없음', '2025.07.09'],
    ] },
    { id: 'no-appeal', label: '인사 개입', stages: [
      ['공소기각', '지방법원', '2026.09.21'], ['항소 없음 · 1심 확정', '', '2026.09.29'],
    ] },
    { id: 'filing', label: '선거법', stages: [[], [], ['상고 제출', '', '2026.11.05']] },
    { id: 'report', label: '체포 저지', stages: [[], [], ['상고 없음 · 2심 확정', '', '2026.11.05 보도']] },
    { id: 'unconfirmed', label: '별건', status: '미확정', stages: [[], ['항소 없음 · 확정 여부 확인 중', '', '2026.11.06']] },
  ] }], 'all');
  list();

  const records = articles(pane);
  const withdrawal = records.find(record => record.includes('2025-07-09'));
  const noAppeal = records.find(record => record.includes('2026-09-29'));
  // 사건명은 굵게(<b class="tl-item__case">, 2026-12-03 사내판과 같게)
  assert.match(withdrawal, /kind--final[^]*항소 취하로 1심 무죄 확정[^]*1심 · (?:<b[^>]*>)?항명 사건/);
  assert.doesNotMatch(withdrawal, /2심|본안 선고 없음/);
  assert.match(noAppeal, /kind--final[^]*항소 없음 · 1심 확정[^]*1심 · (?:<b[^>]*>)?인사 개입/);
  assert.doesNotMatch(pane.innerHTML, /2026-11-05/);
  assert.doesNotMatch(pane.innerHTML, /2026-11-06/);
});

test('timeline orders times from the date and the court, with an unspecified morning still shown', () => {
  const { view, pane, list } = loadTimeline();
  view.render([{ id: 'defendant', name: '피고인', records: [
    { id: 'afternoon', label: '오후 선고', stages: [['선고 예정', '고등법원', '2026.12.04 15:00 예정']] },
    { id: 'morning', label: '오전 공판', stages: [['공판 예정', '지방법원', '2026.12.04 예정 · 오전']] },
    { id: 'court-time', label: '시간이 정해진 공판', stages: [['공판 예정', '지방법원 · 오전 10시 15분', '2026.12.04 예정']] },
    { id: 'date-time', label: '이른 공판', stages: [['공판 예정', '지방법원', '2026.12.04 10:10 예정']] },
  ] }], 'all');
  list();

  const records = articles(pane);
  assert.equal(records.length, 4);
  assert.match(records[0], /이른 공판[^]*10:10/);
  assert.match(records[1], /시간이 정해진 공판[^]*오전 10시 15분/);
  assert.equal(records[1].match(/오전 10시 15분/g).length, 1);
  assert.match(records[2], /오전 공판[^]*지방법원 · 오전/);
  assert.match(records[3], /오후 선고[^]*15:00/);
});

test('timeline groups merged appeal 2026노648 and preserves each linked charge and result', () => {
  const court = '서울고법 형사12-1부 · 2026노648';
  const record = (id, label, result, family) => ({ id, label, family, stages: [[], [result, court, '2027.01.26']] });
  const people = [
    { id: 'president', name: '전 대통령', records: [record('president-main', '내란 본류', '무기징역', 'main')] },
    { id: 'minister', name: '전 장관', records: [
      record('minister-main', '내란 본류', '징역 30년', 'main'),
      record('minister-phone', '비화폰 전달', '무죄'),
      record('minister-leak', '정보사 명단 누설', '징역 2년'),
    ] },
    { id: 'other', name: '다른 피고인', records: [record('other-main', '내란 본류', '선고 예정', 'main')] },
  ];
  const { view, pane, list } = loadTimeline('2027.01.26');
  view.render(people, 'all');
  list();

  const records = articles(pane);
  assert.equal(records.length, 1);
  assert.match(records[0], /피고인·사건별 선고[^]*내란 본류 · 병합 사건[^]*2026노648/);
  assert.match(records[0], /data-case-link="president-main"[^>]*>전 대통령 · 무기징역/);
  assert.match(records[0], /data-case-link="minister-main"[^>]*>전 장관 · 징역 30년/);
  assert.match(records[0], /data-case-link="minister-phone"[^>]*>전 장관 · 비화폰 전달 · 무죄/);
  assert.match(records[0], /data-case-link="minister-leak"[^>]*>전 장관 · 정보사 명단 누설 · 징역 2년/);
  assert.match(records[0], /data-case-link="other-main"[^>]*>다른 피고인 · 선고 예정/);
});

test('a hearing of the same appeal keeps its hearing title', () => {
  const { view, pane, list } = loadTimeline();
  view.render([{ id: 'defendant', name: '피고인', records: [{
    id: 'trial', label: '내란 본류', family: 'main',
    stages: [[], ['공판 예정 · 내란 본류 항소심에 병합', '서울고법 형사12-1부 · 2026노648', '2026.12.03 예정']],
  }] }], 'all');
  list();

  assert.match(articles(pane)[0], /<p class="tl-item__result">공판 예정<\/p>/);
});

// 달 끝 무렵: 이번 달 '오늘부터' 아래에 앞으로 7일 안의 다음 달 일정도 이어서 보여 줌 (처음 화면 '다가오는 선고'와 같은 범위)
test('the current month list continues into next month for the coming 7 days', () => {
  const { view, pane, calendar } = loadTimeline('2026.11.29');
  calendar();
  view.render([{ id: 'd', name: '피고인', records: [
    { id: 'nov', label: '11월 사건', stages: [['선고 예정', '법원', '2026.11.30 예정']] },
    { id: 'dec-in', label: '12월 4일 사건', stages: [['선고 예정', '법원', '2026.12.04 예정']] },
    { id: 'dec-out', label: '12월 9일 사건', stages: [['선고 예정', '법원', '2026.12.09 예정']] },
  ] }], 'all');
  const html = pane.innerHTML;
  assert.match(html, /11월 · 오늘부터/);
  assert.match(html, /12월 · 앞으로 7일 안<small>1건 · 12월 6일까지/);
  assert.ok(html.includes('12월 4일 사건') && !html.includes('12월 9일 사건'));
});

// 종류 필터 (달력·타임라인 공통): 판결·선고 = 법원 판단 + 앞으로 잡힌 선고 / 공판·절차 = 그 밖 (2026-11-30)
test('timeline kind filter separates verdicts from hearings', () => {
  const { view, pane, list, pickKind } = loadTimeline('2026.11.15');
  view.render([{ id: 'd', name: '피고인', records: [
    { id: 'v1', label: '선고 사건', stages: [['징역 1년', '법원', '2026.11.10']] },
    { id: 'v2', label: '선고 예정 사건', stages: [['선고 예정', '법원', '2026.11.20 예정']] },
    { id: 'p1', label: '공판 사건', stages: [['공판 예정', '법원', '2026.11.21 예정']] },
  ] }], 'all');
  list();
  assert.equal(articles(pane).length, 3);
  assert.match(pane.innerHTML, /판결·선고 <small>2<\/small>[^]*공판·절차 <small>1<\/small>/);
  pickKind('verdict');
  assert.deepEqual(articles(pane).map(a => /선고 예정 사건/.test(a) ? 'v2' : /선고 사건/.test(a) ? 'v1' : 'p1').sort(), ['v1', 'v2']);
  pickKind('proc');
  assert.equal(articles(pane).length, 1);
  assert.match(articles(pane)[0], /공판 사건/);
});
