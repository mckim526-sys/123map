// 다가오는 선고 묶음 — 처음 화면 세 곳(clock.js · home-test.js · desk-test.js)이 함께 씀.
//  · 대상: 심급 칸 결과가 '선고 예정'이고 날짜가 오늘(한국 시간) 이후인 것 (stale.js가 지난 예정은 이미 바꿔 둠)
//  · 묶음: 같은 날 · 같은 사건(family) · 같은 심급은 한 줄. 내란 본류 항소심(2026노648)에 병합된 사건은 본류와 한 줄
//  · 같은 사람은 한 번만 · 시각은 날짜 칸과 재판부 칸에서 읽어(v2 타임라인 hearingTime과 같은 규칙) 분 단위로 정렬
(function () {
  function hearingTime(fields) {
    const source = fields.filter(Boolean).join(' · ');
    const exact = /(?:(오전|오후)\s*)?(\d{1,2})(?::(\d{2})\b|시(?:\s*(\d{1,2})분)?)/.exec(source);
    if (exact) {
      const [, period, hour, minutes, koreanMinutes] = exact;
      const hours = period ? +hour % 12 + (period === '오후' ? 12 : 0) : +hour;
      return {label: exact[0], order: hours * 60 + Number(minutes || koreanMinutes || 0)};
    }
    const period = (source.match(/오전|오후/) || [''])[0];
    return {label: period, order: period === '오전' ? 719.5 : period === '오후' ? 1439.5 : 1440};
  }
  function groups(persons, today) {
    const map = new Map();
    persons.forEach(p => (p.records || []).forEach(r => (r.stages || []).forEach((s, i) => {
      if (!Array.isArray(s)) return;
      const d = (String(s[2] || '').match(/\d{4}\.\d{2}\.\d{2}/) || [])[0];
      if (!d || d < today || !/선고 예정/.test(s[0] || '')) return;
      const family = i === 1 && /\b2026노648\b/.test(s[1] || '') ? 'main' : r.family || r.id;
      const key = [d, family, i].join('|');
      let g = map.get(key);
      if (!g) {
        // 시각: 날짜 칸만 봄 (재판부 칸의 사건번호 숫자를 시각으로 잘못 읽지 않게, 재판부 칸은 '·'로 나눈 조각 중 시각처럼 생긴 것만)
        const courtTime = String(s[1] || '').split(/\s*·\s*/).filter(x => /^(오전|오후)|^\d{1,2}:\d{2}$|\d{1,2}시/.test(x));
        const t = hearingTime([String(s[2] || '').replace(/^\d{4}\.\d{2}\.\d{2}/, ''), ...courtTime]);
        g = {d, i, r, time: t.label, order: t.order, court: s[1] || '', people: []};
        map.set(key, g);
      }
      if (!g.people.some(v => v.p.id === p.id)) g.people.push({p, r});
    })));
    return [...map.values()].sort((a, b) => a.d.localeCompare(b.d) || a.order - b.order);
  }
  window.Upcoming = {groups, hearingTime};
})();
