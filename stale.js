// 날짜가 지난 '예정' 일정을 화면에서만 '결과 확인 중'으로 바꿔 보여 줌 (reader-data.js 파일은 그대로).
// 정기 갱신(평일 22시)이 늦거나 빠져도 이미 지난 선고·공판이 '예정'으로 보이지 않게 하는 안전장치.
//  · 기준: 한국 시간 오늘. 오늘 날짜의 '예정'은 그대로 두고(그날 밤 갱신 전), 어제 이전 것만 바꿈
//  · 심급 칸·추가 일정: '선고 예정' → '선고 결과 확인 중', 그 밖의 '…예정' → '결과 확인 중' · 날짜 칸의 '예정' 글자는 뗌
//  · 같은 기록의 상태 배지(status)·진행 표시(progress.label)·메모(note)에 그 날짜('M월 D일 …예정')가 있으면 함께 고침
//    (배지만 '12월 4일 선고 예정'으로 남아 심급 칸과 어긋나지 않게). 메모는 '…예정입니다' → '…예정이었습니다'
//  · 데이터 원본 값은 s.scheduled에 남김 (필요하면 화면에서 참고)
// clock.html은 reader-data.js 바로 뒤에, v2는 loader.js가 데이터 다음에 불러옴.
(function () {
  if (typeof persons === 'undefined') return;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '.');
  const after = (mid, md) => md + (/선고/.test(mid) ? ' 선고 결과 확인 중' : mid.trim() ? ` ${mid.trim()} 결과 확인 중` : ' 결과 확인 중');
  persons.forEach(p => (p.records || []).forEach(r => {
    const past = [];   // 바꾼 일정의 [날짜, 심급 번호(추가 일정은 -1)]
    [...(r.stages || []).map((s, i) => [s, i]), ...(r.next || []).map(s => [s, -1])].forEach(([s, i]) => {
      if (!Array.isArray(s)) return;
      const d = (String(s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [])[0];
      if (!d || d >= today || !/예정/.test(String(s[0] || '') + String(s[2] || ''))) return;
      s.scheduled = [s[0], s[2]];
      s[0] = /선고/.test(s[0] || '') ? '선고 결과 확인 중' : '결과 확인 중';
      s[2] = String(s[2]).replace(/\s*예정/g, '').trim();
      past.push([d, i]);
    });
    if (!past.length) return;
    past.forEach(([d]) => {
      const [, m, dd] = d.split('.'), md = `${+m}월 ${+dd}일`;
      // 앞 숫자에 붙은 경우(11월 2일 안의 '1월 2일')는 건너뜀 · 문장·조각 경계(·, ,) 안에서만
      // (옛 아이폰 사파리가 모르는 정규식 뒤보기 대신 앞 글자를 그룹으로 잡아 그대로 되돌려 씀)
      const inBadge = new RegExp(`(^|\\D)${md}([^·,]*?)\\s*예정`, 'g');
      if (typeof r.status === 'string') r.status = r.status.replace(inBadge, (all, pre, mid) => pre + after(mid, md));
      if (typeof r.note === 'string') r.note = r.note.replace(new RegExp(`(^|\\D)(${md}[^.]*?)예정입니다`, 'g'), '$1$2예정이었습니다');
    });
    // 진행 표시: 바뀐 심급과 같은 단계의 '…예정'
    const pr = r.progress;
    if (pr && typeof pr.label === 'string' && past.some(([, i]) => i + 1 === pr.stage)) {
      pr.label = pr.label.replace(/선고\s*예정/, '선고 결과 확인 중').replace(/\S*\s*예정/, '결과 확인 중');
    }
  }));
})();
