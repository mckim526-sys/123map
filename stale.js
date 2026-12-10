// 날짜가 지난 '예정' 일정을 화면에서만 '결과 확인 중'으로 바꿔 보여 줌 (reader-data.js 파일은 그대로).
// 정기 갱신(평일 22시)이 늦거나 빠져도 이미 지난 선고·공판이 '예정'으로 보이지 않게 하는 안전장치.
//  · 기준: 한국 시간 오늘. 어제 이전 '예정'은 바꾸고, 오늘 '예정'은 시각이 적혀 있으면 그 시각 + 2시간이 지난 뒤 바꿈(시각이 없으면 그날 밤 갱신 전까지 그대로)
//  · 심급 칸·추가 일정: '선고 예정' → '선고 결과 확인 중', 결심·구형 → '결과 확인 중' · 날짜 칸의 '예정' 글자는 뗌
//  · 선고·결심이 아닌 보통 공판·공판준비기일(2026-12-10 사용자 요청: 지나도 따로 나올 결과가 없음):
//    심급 칸은 '재판 중'(화면에서 '1심 재판 중'), 추가 일정은 '예정'만 뗀 '공판'·'첫 공판' 등(지난 기일 기록) ·
//    상태 배지·진행 표시의 'M월 D일 …공판 예정'은 '1심 재판 중'으로 바꾸고 '1심 첫 공판 진행' 같은 지난 절차 조각은 뺌 ·
//    원래 기일 이름은 s.held에 남김(타임라인은 '1심 공판'으로) · '재판 중' 칸의 날짜는 가장 최근 공판(s.heldOn) ·
//    상세 화면은 지난 보통 공판 줄을 감춤(v2/js/views/detail.js)
//  · 같은 기록의 상태 배지(status)·진행 표시(progress.label)·메모(note)에 그 날짜('M월 D일 …예정')가 있으면 함께 고침
//    (배지만 '12월 4일 선고 예정'으로 남아 심급 칸과 어긋나지 않게). 메모는 '…예정입니다' → '…예정이었습니다'
//  · 데이터 원본 값은 s.scheduled에 남김 (필요하면 화면에서 참고)
// clock.html은 reader-data.js 바로 뒤에, v2는 loader.js가 데이터 다음에 불러옴.

// 형태 보정: 데이터에 칸 하나가 빠져도(인물의 agencies, 기록의 charges, 빈 심급 칸 등) 화면 전체가 멈추지 않게
// 빈 목록·빈 칸으로 채움. 기록이 하나도 없는 인물은 화면에 그릴 수 없어 뺌. 바로잡는 기준은 tests/data-shape.test.cjs
(function () {
  if (typeof persons === 'undefined' || !Array.isArray(persons)) return;
  const arr = v => Array.isArray(v) ? v : [];
  const str = v => v == null ? '' : String(v);
  const cell = (s, n) => Array.isArray(s) ? s.map(str) : Array(n).fill('');
  const fixed = [];
  for (let i = persons.length - 1; i >= 0; i--) {
    const p = persons[i];
    const records = p && typeof p === 'object' ? arr(p.records).filter(r => r && typeof r === 'object' && r.id) : [];
    if (!p || !p.id || !records.length) { persons.splice(i, 1); fixed.push(p && p.id || '(빈 인물)'); continue; }
    p.records = records;
    if (!Array.isArray(p.agencies)) { p.agencies = []; fixed.push(p.id); }
    p.name = str(p.name); p.role = str(p.role);
    records.forEach(r => {
      ['agency', 'title', 'label', 'status', 'note'].forEach(k => { r[k] = str(r[k]); });
      r.stages = [0, 1, 2].map(k => cell(arr(r.stages)[k], 3));
      r.charges = arr(r.charges).filter(c => c && typeof c === 'object').map(c => Object.assign(c, {
        name: str(c.name), act: str(c.act), judgments: [0, 1, 2].map(k => str(arr(c.judgments)[k])),
      }));
      r.members = arr(r.members).length ? r.members : [p.id];
      r.news = arr(r.news).filter(n => n && n.url);
      if (r.next !== undefined) r.next = arr(r.next).filter(Array.isArray).map(n => cell(n));
    });
  }
  if (fixed.length && typeof console !== 'undefined') console.warn('재판 데이터 형태 보정:', fixed.reverse().join(', '));
})();

(function () {
  if (typeof persons === 'undefined') return;
  const kst = new Date(Date.now() + 9 * 3600e3).toISOString();
  const today = kst.slice(0, 10).replace(/-/g, '.'), nowMin = +kst.slice(11, 13) * 60 + +kst.slice(14, 16);
  // 오늘 일정이라도 시각이 적혀 있으면(날짜 칸·재판부 칸의 '14:00', '오후 3시' 등 — upcoming.js와 같은 규칙) 그 시각에서 2시간이 지나면 지난 일정으로 봄
  //  (선고가 오후 2시에 끝났는데 밤 갱신 전까지 '다가오는 선고 · 오늘'로 남지 않게, 2026-11-29)
  const minuteOf = s => {
    const src = [String(s[2] || '').replace(/\d{4}\.\d{2}\.\d{2}/, ''), s[1]].filter(Boolean).join(' · ');
    const m = /(?:(오전|오후)\s*)?(\d{1,2})(?::(\d{2})\b|시(?:\s*(\d{1,2})분)?)/.exec(src);
    if (!m) return null;
    return (m[1] ? +m[2] % 12 + (m[1] === '오후' ? 12 : 0) : +m[2]) * 60 + Number(m[3] || m[4] || 0);
  };
  const isPast = (d, s) => d < today || (d === today && minuteOf(s) !== null && nowMin >= minuteOf(s) + 120);
  const after = (mid, md) => md + (/선고/.test(mid) ? ' 선고 결과 확인 중' : mid.trim() ? ` ${mid.trim()} 결과 확인 중` : ' 결과 확인 중');
  // 결과가 따로 나오는 기일(선고·결심·구형·판결)인지 · 아니면 보통 공판(지나면 '재판 중')
  const DECISIVE = /선고|결심|구형|판결/;
  const STAGE_WORD = /^(?:[123]심|항소심|상고심|파기환송심|환송심|대법원)/;
  // 상태 배지에서 지난 보통 공판과 함께 빼는 절차 조각: '1심', '1심 첫 공판 진행', '1심 공판준비 종결', '1심 공판 진행 중'
  const ROUTINE_SEG = /^(?:[123]심|항소심|상고심|파기환송심|환송심)?\s*(?:(?:첫|다음|두 번째|세 번째|네 번째)\s*)?(?:공판준비기일|공판준비|준비기일|공판)?\s*(?:진행|종결)?\s*(?:중)?$/;
  const stageLabel = i => (i === 2 ? '대법원' : i >= 0 ? `${i + 1}심` : '');
  const going = label => (label ? `${label} 재판 중` : '재판 중');
  const heldName = t => String(t || '').replace(/\s*예정/g, '').replace(/(^|·\s*)다음\s+/g, '$1').trim() || '공판';
  // 배지·진행 표시의 'M월 D일 …예정'(보통 공판)을 '1심 재판 중'으로, 지난 절차 조각은 뺌 (날짜가 없으면 그대로)
  function routineBadge(text, md, label) {
    const dated = new RegExp(`(^|\\D)${md}[^·,]*?\\s*예정`);
    const segs = text.split(/\s*·\s*/);
    const at = segs.findIndex(x => dated.test(x));
    if (at < 0) return text;
    const lead = ((segs.find(x => STAGE_WORD.test(x)) || '').match(STAGE_WORD) || [label])[0];
    const out = [];
    segs.forEach((x, k) => {
      const y = k === at ? x.replace(dated, (all, pre) => pre + going(lead)) : x;
      if ((k === at || !ROUTINE_SEG.test(y.trim())) && !out.includes(y)) out.push(y);
    });
    return out.join(' · ');
  }
  persons.forEach(p => (p.records || []).forEach(r => {
    const past = [];   // 바꾼 일정의 [날짜, 심급 번호(추가 일정은 -1)]
    [...(r.stages || []).map((s, i) => [s, i]), ...(r.next || []).map(s => [s, -1])].forEach(([s, i]) => {
      if (!Array.isArray(s)) return;
      const d = (String(s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [])[0];
      if (!d || !isPast(d, s) || !/예정/.test(String(s[0] || '') + String(s[2] || ''))) return;
      const routine = !DECISIVE.test(`${s[0] || ''} ${s[2] || ''}`);
      s.scheduled = [s[0], s[2]];
      if (routine) {
        s.held = heldName(s[0]);
        s[0] = i < 0 ? s.held : '재판 중';
      } else s[0] = /선고/.test(s[0] || '') ? '선고 결과 확인 중' : '결과 확인 중';
      s[2] = String(s[2]).replace(/\s*예정/g, '').trim();
      past.push([d, i, routine, i < 0 ? String(s[3] || '') : stageLabel(i)]);
    });
    if (!past.length) return;
    // '재판 중'이 된 심급 칸의 날짜는 가장 최근에 열린 공판으로(같은 심급의 지난 추가 일정까지 봄) — s.heldOn, 상세 화면이 씀 (2026-12-10 사용자 요청)
    r.stages.forEach((s, i) => {
      if (!Array.isArray(s) || !s.held) return;
      const label = stageLabel(i);
      const latest = [s, ...(r.next || []).filter(n => Array.isArray(n) && n.held && (!n[3] || n[3] === label))]
        .map(x => String(x[2] || '')).reduce((a, b) => (b.slice(0, 10) > a.slice(0, 10) ? b : a));
      if (latest !== s[2]) s.heldOn = latest;
    });
    past.forEach(([d, , routine, label]) => {
      const [, m, dd] = d.split('.'), md = `${+m}월 ${+dd}일`;
      // 앞 숫자에 붙은 경우(11월 2일 안의 '1월 2일')는 건너뜀 · 문장·조각 경계(·, ,) 안에서만
      // (옛 아이폰 사파리가 모르는 정규식 뒤보기 대신 앞 글자를 그룹으로 잡아 그대로 되돌려 씀)
      const inBadge = new RegExp(`(^|\\D)${md}([^·,]*?)\\s*예정`, 'g');
      if (typeof r.status === 'string') {
        r.status = routine ? routineBadge(r.status, md, label) : r.status.replace(inBadge, (all, pre, mid) => pre + after(mid, md));
      }
      if (r.progress && typeof r.progress.label === 'string' && routine) r.progress.label = routineBadge(r.progress.label, md, label);
      if (typeof r.note === 'string') r.note = r.note.replace(new RegExp(`(^|\\D)(${md}[^.]*?)예정입니다`, 'g'), '$1$2예정이었습니다');
    });
    // 진행 표시: 바뀐 심급과 같은 단계의 '…예정' (선고·결심은 '결과 확인 중', 보통 공판은 '1심 재판 중')
    const pr = r.progress;
    const same = past.filter(([, i]) => i + 1 === pr?.stage);
    if (pr && typeof pr.label === 'string' && same.length) {
      if (same.some(x => !x[2])) pr.label = pr.label.replace(/선고\s*예정/, '선고 결과 확인 중').replace(/\S*\s*예정/, '결과 확인 중');
      else if (/예정/.test(pr.label) && !DECISIVE.test(pr.label)) pr.label = going(stageLabel(pr.stage - 1));
    }
  }));
})();
