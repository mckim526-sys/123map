const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'reader-data.js'), 'utf8');
const data = {};
vm.runInNewContext(source + ';this.data={persons,catalogSources};', data);

test('reader article links contain MBC originals only', () => {
  const allowed = url => new URL(url).hostname === 'imnews.imbc.com';
  for (const person of data.data.persons) for (const record of person.records) {
    for (const news of record.news || []) assert.ok(allowed(news.url), `${person.id}/${record.id}: non-MBC link`);
  }
  for (const [, url] of data.data.catalogSources) assert.ok(allowed(url), 'non-MBC catalog link');
});

// MBC 기사 주소 끝 번호(…/기사번호_코드.html)는 섹션·연도마다 PC판 코드가 있고, 코드+1은 AMP(모바일) 화면이다.
// 예: replay/2026/nwdesk 37004(PC) · 37005(AMP). 검색 결과에서 AMP 주소를 그대로 가져오면 PC에서도 모바일 화면으로 열림
// (2026-12-07 사용자 지적 — 22건을 페이지의 canonical(PC) 주소로 바꿈). 확인한 AMP 코드와, 같은 섹션에 코드와 코드+1이 함께 있는 경우를 막음
const MBC_AMP_CODES = new Set([35667, 36200, 36432, 36439, 36516, 36712, 36719, 36770, 36777, 36791, 36800, 36808, 36833, 36912, 36919, 36968, 36975, 36982, 36990, 37005, 37013]);
test('MBC article links use the PC page, not the AMP (mobile) page', () => {
  const urls = [];
  for (const person of data.data.persons) for (const record of person.records) {
    for (const news of record.news || []) urls.push([`${person.id}/${record.id}`, news.url]);
  }
  for (const [label, url] of data.data.catalogSources) urls.push([`catalog ${label}`, url]);
  const codes = new Map();
  for (const [where, url] of urls) {
    const m = new URL(url).pathname.match(/^\/(news|replay)\/(\d{4})\/([a-z0-9]+)\/article\/\d+_(\d+)\.html$/);
    if (!m) continue;
    const code = Number(m[4]);
    assert.ok(!MBC_AMP_CODES.has(code), `${where}: AMP(모바일) 주소 ${url} — 끝 번호를 ${code - 1}로 (페이지의 canonical 주소)`);
    const key = `${m[1]}/${m[2]}/${m[3]}`;
    if (!codes.has(key)) codes.set(key, new Set());
    codes.get(key).add(code);
  }
  for (const [key, set] of codes) for (const code of set) {
    assert.ok(!set.has(code - 1), `${key}: 코드 ${code - 1}와 ${code}가 함께 있음 — ${code}는 AMP(모바일) 주소일 수 있음`);
  }
});

test('private verification source URLs are absent from public data bytes', () => {
  for (const url of source.match(/https?:[^"\s]+/g) || []) {
    const host = new URL(url).hostname;
    assert.ok(host === 'imbc.com' || host.endsWith('.imbc.com'), 'private source URL in public data');
  }
});

// 재판 상세의 안내 상자(note)는 3줄 이내 — 320px 화면에서도 3줄에 들어가는 길이(80자)까지
test('record notes stay within three lines (80 characters)', () => {
  for (const person of data.data.persons) for (const record of person.records) {
    const note = record.note || '';
    assert.ok(note.length <= 80, `${person.name}/${record.id}: note ${note.length}자 — 3줄(80자) 이내로 요약`);
  }
});

// 재판부 칸(심급 stages[i][1], 추가 일정 next[][1])에는 법원·재판부·사건번호·시간만 — 판사 이름(재판장·주심·배석)은 쓰지 않음
const COURT = /법원|지법|고법|재판부|단독|합의|형사|민사|대법|특검|^지원$|^[가-힣]{2,}지원$/;
const STOP = new Set(['확정', '취하', '보도', '선고', '미확인', '진행', '미정', '예정', '심리', '변론', '종결', '기각', '파기', '환송', '미진행', '미도달', '공판', '항소', '상고']);
const isName = x => /^[가-힣]{2,4}$/.test(x) && !COURT.test(x) && !STOP.has(x);
// 직함이 이름 앞('재판장 지귀연', '(대법관 노태악)')이든 뒤('지귀연 부장판사')든, 칸 안 어디에 있든 잡음
const TITLE = '재판장|주심|배석|부장판사|판사|대법관';
const judgeIn = court => new RegExp(`(${TITLE})\\s*[가-힣]{2,4}|[가-힣]{2,4}\\s*(${TITLE})(?![가-힣])`).test(court)
  || court.split(/\s+·\s+|[()]/).some(seg => seg.split(/\s*·\s*/).filter(Boolean).some(x => isName(x.trim())));

test('judge-name check catches titles before or after the name', () => {
  for (const bad of ['형사합의25부 · 재판장 지귀연', '형사합의25부(재판장 지귀연)', '대법원 2부 · 대법관 노태악', '대법원 2부 · 주심 노태악',
    '서울고법 형사12-1부 · 지귀연 부장판사', '서울중앙지법 형사25부 · 지귀연']) assert.ok(judgeIn(bad), bad);
  for (const ok of ['서울중앙지법 형사25부 · 2025고합129 등', '서울고법 형사12-1부 · 2026노648', '대법원 전원합의체 · 2026도1234',
    '대법원 2부', '중앙지역군사법원', '서울중앙지법 형사합의27부 · 2025고합1506', '오전 10시 15분', '']) assert.ok(!judgeIn(ok), ok);
});

test('court fields do not name judges', () => {
  for (const person of data.data.persons) for (const record of person.records) {
    const rows = [...(record.stages || []).map((st, i) => [`${i + 1}심`, st && st[1]]), ...(record.next || []).map(nx => ['일정', nx && nx[1]])];
    for (const [where, court] of rows) {
      assert.ok(!judgeIn(String(court || '')), `${person.name}/${record.id} ${where} 재판부 칸에 판사 이름: "${court}"`);
    }
  }
});

// 출처·보도 목록(catalogSources) 제목 앞 날짜는 같은 기사의 재판 기록 날짜(MBC 원문 게시일)와 같아야 함
test('source list dates match the record article dates', () => {
  const byUrl = new Map();
  for (const person of data.data.persons) for (const record of person.records) for (const n of record.news || []) byUrl.set(n.url, n.date);
  for (const [title, url] of data.data.catalogSources) {
    const m = String(title).match(/^(\d{4}-\d{2}-\d{2})/);
    if (m && byUrl.has(url)) assert.equal(m[1], byUrl.get(url), `출처·보도 날짜가 기록과 다름: ${title.slice(0, 40)}`);
  }
});

// 변경 기록(화면 '최근 업데이트'에 쓰임) 날짜는 오늘(한국 시간)보다 늦을 수 없음
test('changelog dates are not in the future (KST)', () => {
  const log = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'changelog.js'), 'utf8') + ';this.c=SITE_CHANGES;',
    Object.assign(log, { document: { getElementById: () => null }, persons: [] }));
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  for (const [date, text] of log.c) assert.ok(date <= today, `변경 기록 날짜가 오늘(${today})보다 늦음: ${date} ${text.slice(0, 30)}`);
});

// 독자에게 보이는 글(메모·기소 내용·상태 배지)에 작업 메모·단서 문장을 넣지 않음 (AGENTS.md '자료 반영')
test('reader-facing text has no work-memo sentences', () => {
  const MEMO = /대조 중|확인했습니다|확인 중입니다|구별합니다|구형은 선고형이 아닙니다|유무죄 선고가 아닙니다|판결문을 대체하지 않습니다|판단 요약입니다/;
  for (const person of data.data.persons) for (const record of person.records) {
    for (const [where, text] of [['메모', record.note], ['상태', record.status], ...record.charges.map(c => ['기소 내용', c.act])]) {
      assert.ok(!MEMO.test(String(text || '')), `${person.name}/${record.id} ${where}에 작업 메모: "${String(text).slice(0, 60)}"`);
    }
  }
});
