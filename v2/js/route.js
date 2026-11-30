// 주소(해시) 해석 — 화면과 떨어진 순수 함수라 main.js가 쓰고 tests/navigation.test.cjs가 그대로 시험함
//   #now #map #list #timeline #night   보기 (#now 지금 재판, 2026-11-30)
//   #person/<id>[/<case>]         인물 재판 상세 (없는 사건이면 그 사람의 첫 재판)
//   빈 주소 · #start              처음 화면(clock.html) — 안에 들어가 있으면 관계도
//   그 밖                          전체 관계도로
const Route = (() => {
  const VIEWS = ['now', 'map', 'list', 'timeline', 'night'];

  // #person/<id>/<caseId> — 존재하지 않는 인물이거나 형태가 틀리면 null
  function person(hash, people) {
    const parts = String(hash || '').split('/');
    if (parts[0] !== '#person' || !parts[1] || parts.length > 3) return null;
    try {
      const id = decodeURIComponent(parts[1]), cid = parts[2] ? decodeURIComponent(parts[2]) : '';
      const p = people.find(v => v.id === id);
      if (!p || !p.records || !p.records.length) return null;
      const record = p.records.find(r => r.id === cid);
      return { id: p.id, caseId: (record || p.records[0]).id, missingCase: !!cid && !record };
    } catch (_) { return null; }
  }

  // 주소 → 할 일
  //   now: 지금 보기 · fromParent: clock.html의 링크·주소(사진, 다가오는 선고 줄, 공유 주소)로 들어옴
  //   인물 주소 → { person, view: 바꿀 보기(없으면 null) }
  //     바깥에서 들어오면 늘 관계도에서 엶. 지도 안에서 고른 인물은 보던 보기 그대로.
  //     '그날 밤'은 재판 상세를 숨기므로 뒤로·앞으로 가기로 상세 주소가 와도 관계도로 바꿈
  //   그 밖 → { view, home: 처음 화면 주소, unknown: 알 수 없는 주소(#map으로 바꾸고 필터·검색 초기화) }
  function plan(hash, people, now, fromParent) {
    const p = person(hash, people);
    if (p) return { person: p, view: (fromParent && now !== 'map') || now === 'night' ? 'map' : null };
    const name = String(hash || '').slice(1) || 'map';
    const known = VIEWS.indexOf(name) >= 0;
    return { person: null, view: known ? name : 'map', home: !hash || hash === '#start', unknown: !known };
  }

  return { VIEWS, person, plan };
})();
if (typeof module !== 'undefined') module.exports = Route;
