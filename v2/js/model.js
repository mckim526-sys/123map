// 데이터 모델: 인물·사건 사이의 관계를 '기록된 사실'로만 계산합니다.
const Model = (() => {
  /* global persons, agencies, relations, catalogSources */
  const people = persons;
  const byId = new Map(people.map(p => [p.id, p]));
  const ROOT_ID = 'yoon';

  // 특검 최종 브리핑 기소 인원 [발표 인원, 설명, 그중 법인 수] — 특검 칩은 '그 특검이 기소한 사람'만 셈(법인 제외)
  //  · 다른 기관이 기소한 재판(기록의 indictedBy)은 지도에는 함께 수록하되 특검 기소 인원에서는 뺌 (2026-12-02)
  const AGENCY_TOTALS = {
    //  · 설명은 '출처·보도' 창에 그대로 붙는 덧말 (2026-12-04 쉬운 말로 다시 씀 — 발표 인원과의 차이는 dialogs.js가 계산해 문장으로)
    '내란특검': [27, '', 0],
    '김건희 특검': [66, '기소 연인원(사건별로 센 수)은 76명', 1],
    '해병대 특검': [33, '', 0],
    '종합특검': [58, '빠진 법인은 21그램', 1],
  };
  // 내란 본류 핵심 피고인 (명시적 기록이 없어도 본류로 연결)
  const CORE_LEADERS = ['yoon', 'kim'];
  const CORE_MEMBERS = ['kim', 'noh', 'gun', 'cho', 'bong', 'mok', 'seung'];

  const get = id => byId.get(id) || byId.get(ROOT_ID);
  const scopeOf = agency => (agency && agency !== 'all') ? agency : null;
  const recordsIn = (p, scope) => scope ? p.records.filter(r => r.agency === scope) : p.records;
  const names = (r, id) => (r.members || []).includes(id);

  // 두 인물을 잇는 사건들 (순서: 같은 재판 → 같은 사건 별도 재판 → 그 밖의 관계)
  // 선 이름(linkLabel)·연결 팝업·팝업에서 누르는 재판 상세가 모두 이 목록의 같은 사건을 씀
  //  { key, title, kind: 'co'|'sep'|'rel', records: [{ person, record }] }
  const FAMILY_TIE = /배우자|모녀|남매|부부|가족|오빠|누나|형제|자매|부자|모자/;
  function sameTrialRec(p, r, other) { // other 사람의 기록 중 r과 같은 재판인 것
    return other.records.find(o => o.id === r.id && (names(o, p.id) || names(r, other.id)))
      || (r.family && other.records.find(o => o.family === r.family))
      || other.records.find(o => names(o, p.id) && o.label === r.label)
      || other.records.find(o => names(r, other.id) && o.label === r.label);
  }
  function linkCases(a, b, agency) {
    if (a.id === b.id) return [];
    const scope = scopeOf(agency);
    const ra = recordsIn(a, scope), rb = recordsIn(b, scope);
    const out = [], seen = new Set();
    for (const r of ra) { // 같은 재판
      if (!trialmates(a, r).has(b.id)) continue;
      const key = 'co:' + (r.family || r.id); if (seen.has(key)) continue; seen.add(key);
      const o = sameTrialRec(a, r, b);
      out.push({ key, title: r.label, kind: 'co', records: [{ person: a, record: r }, ...(o && (!scope || o.agency === scope) ? [{ person: b, record: o }] : [])] });
    }
    for (const [p, q, rs, qs] of [[a, b, ra, rb], [b, a, rb, ra]]) { // 같은 사건 · 별도 재판
      for (const r of rs) {
        if (!(r.related || []).includes(q.id) || trialmates(p, r).has(q.id)) continue;
        const o = qs.find(x => (x.related || []).includes(p.id));
        const key = 'sep:' + [r.id, o?.id].sort().join('|'); if (seen.has(key)) continue; seen.add(key);
        out.push({ key, title: `${r.label} · 별도 재판`, kind: 'sep', records: [{ person: p, record: r }, ...(o ? [{ person: q, record: o }] : [])] });
      }
    }
    const manual = relations.find(([x, y, , only]) =>
      ((x === a.name && y === b.name) || (x === b.name && y === a.name)) && (!scope || !only || only === scope));
    if (manual) { // 그 밖의 관계: 같은 이름의 기록이 있으면 함께 보여 줌
      const label = manual[2], recs = [];
      for (const [p, rs] of [[a, ra], [b, rb]]) for (const r of rs)
        if (r.label === label || (r.label?.length >= 4 && label.includes(r.label))) recs.push({ person: p, record: r });
      out.push({ key: 'rel:' + label, title: label, kind: 'rel', records: recs, family: FAMILY_TIE.test(label) });
    } else if (!out.length && (!scope || scope === '내란특검') && CORE_LEADERS.includes(a.id) && CORE_MEMBERS.includes(b.id)) {
      out.push({ key: 'rel:core', title: '내란 본류', kind: 'rel', records: [] });
    }
    // 가족 관계(배우자 등)는 선 이름으로 가장 먼저
    const fam = out.findIndex(c => c.family);
    if (fam > 0) out.unshift(...out.splice(fam, 1));
    return out;
  }
  // 두 인물을 잇는 이유(라벨): linkCases의 첫 사건 이름. 연결이 없으면 null.
  function linkLabel(a, b, agency) {
    const c = linkCases(a, b, agency)[0];
    return c ? c.title : null;
  }

  // 같은 사건(혐의)인데 따로 기소돼 별도로 재판받는 사람 id (record.related에서 같은 재판 사람은 뺌)
  function separateTrial(person, record) {
    const mates = trialmates(person, record);
    return (record.related || []).filter(id => id !== person.id && !mates.has(id) && byId.has(id));
  }

  // 같은 재판에서 함께 기소·재판받는 사이인가
  function triedTogether(a, b, agency) {
    if (a.id === b.id) return false;
    const scope = scopeOf(agency);
    const ra = recordsIn(a, scope), rb = recordsIn(b, scope);
    return ra.some(r => names(r, b.id)) || rb.some(r => names(r, a.id))
      || ra.some(r => r.family && rb.some(o => o.family === r.family));
  }

  // 한 재판의 다른 피고인 id 집합
  function trialmates(person, record) {
    const ids = new Set(record?.members || []);
    if (record?.family) people.forEach(p => { if (p.records.some(r => r.family === record.family)) ids.add(p.id); });
    ids.delete(person.id);
    return ids;
  }

  const searchText = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/채\s*해병/g, '채상병');
  const searchKey = value => searchText(value).replace(/[^\p{L}\p{N}]+/gu, '');
  const DOCKET_NUMBER = /\b(?:19|20)\d{2}\s*(?!년)[가-힣]{1,4}\s*\d+/g;
  function docketNumbers(record) {
    // 사건번호는 재판부 칸과 기존 기록의 날짜 칸에 모두 들어갈 수 있습니다.
    return [...(record.stages || []), ...(record.next || [])]
      .flatMap(([, court, date]) => [court, date])
      .flatMap(value => String(value ?? '').normalize('NFKC').match(DOCKET_NUMBER) || []);
  }

  const searchIndex = people.map(person => ({
    person,
    name: searchKey(person.name),
    role: searchKey(person.role),
    records: person.records.map(record => ({
      record,
      fields: [record.title, record.label, ...(record.charges || []).map(charge => charge.name), ...docketNumbers(record)]
        .map(searchKey).filter(Boolean),
    })),
  }));

  function search(agency, rawQuery) {
    const query = String(rawQuery ?? '').trim();
    const key = searchKey(query);
    const terms = searchText(query)
      .replace(DOCKET_NUMBER, searchKey)
      .replace(/(\d)[^\p{L}\p{N}\s]+(?=\d)/gu, '$1')
      .match(/[\p{L}\p{N}]+/gu) || [];
    const scope = scopeOf(agency);
    const candidates = !query || key ? searchIndex : [];
    const ranked = [];
    const matches = fields => fields.some(field => field.includes(key))
      || terms.every(term => fields.some(field => field.includes(term)));

    for (const { person, name, role, records } of candidates) {
      const scoped = records.filter(({ record }) => !scope || record.agency === scope);
      if (!scoped.length) continue;
      // 같은 우선순위 안에서는 기존 인물 순서를 유지합니다.
      const identity = [name, role];
      let rank = 4;
      if (key && name === key) rank = 0;
      else if (key && name.startsWith(key)) rank = 1;
      else if (key && name.includes(key)) rank = 2;
      else if (key && matches(identity)) rank = 3;
      // 사건 검색어의 여러 단어는 같은 기록과 그 피고인의 이름·직책에서 찾습니다.
      const caseTerms = terms.filter(term => !name.includes(term));
      const nameAndCase = rank === 3 && caseTerms.length > 0 && caseTerms.length < terms.length;
      const matchingCases = query && rank >= 3 ? scoped.filter(({ fields }) =>
        (rank === 4 && matches([...identity, ...fields]))
        || (nameAndCase && caseTerms.every(term => fields.some(field => field.includes(term))))
      ) : [];
      const personMatch = rank < 4 && !matchingCases.length;
      const matching = !query || personMatch ? scoped : matchingCases;
      if (matching.length) ranked.push({ rank, person, personMatch, records: matching.map(({ record }) => record) });
    }

    const entries = ranked.sort((a, b) => a.rank - b.rank)
      .map(({ person, personMatch, records }) => ({ person, personMatch, records }));
    const recordsByPerson = new Map(entries.map(({ person, records }) => [person.id, records]));
    return {
      query,
      people: entries.map(({ person }) => person),
      entries,
      recordsFor: person => recordsByPerson.get(person.id) || [],
    };
  }

  function filterPeople(agency, query) {
    return search(agency, query).people;
  }

  // 연결선의 근거가 되는 사건 묶음 (공개된 사건 기록만 사용)
  function sharedCases(a, b, label, agency) {
    if (agency !== undefined) return linkCases(a, b, agency);
    if (!label || a.id === b.id) return [];
    const groups = new Map();
    for (const [p, other] of [[b, a], [a, b]]) {
      for (const r of p.records) {
        const related = names(r, other.id)
          || (r.family && other.records.some(o => o.family === r.family))
          || r.label === label
          || (r.label?.length >= 4 && label.includes(r.label))
          || other.records.some(o => names(o, p.id) && o.label === r.label);
        if (!related) continue;
        const key = r.family || r.agency + ':' + r.label;
        if (!groups.has(key)) groups.set(key, { title: r.label, records: [] });
        groups.get(key).records.push({ person: p, record: r });
      }
    }
    return [...groups.values()];
  }

  function agencyRoot(agency) {
    return agency === '김건희 특검' ? 'keon' : agency === '해병대 특검' ? 'park-jh' : ROOT_ID;
  }

  // 기소 주체: 기록에 indictedBy(기소한 기관)가 있으면 그 특검이 기소한 재판이 아님. heldBy = 지금 공소를 유지하는 쪽
  //  예) 박정훈 항명 사건 = 군검찰 기소 · 특검이 넘겨받음 / 창원 공천 사건 = 창원지검 기소 · 검찰이 공소 유지
  const byLabel = r => !r || !r.indictedBy ? '' : `${r.indictedBy} 기소 · ${r.heldBy === '특검' ? '특검이 넘겨받은 재판' : `${r.heldBy || r.indictedBy}이 공소 유지`}`;
  // 특검별 인원: indicted = 그 특검이 기소한 사람(칩·출처 창의 숫자), total = 지도에 함께 수록한 사람
  //  others = 지도·목록에는 있지만 숫자에서 뺀 사람 [{ name, by: 기소한 기관 }] — 칩 설명·출처 창에서 이름으로 알림 (2026-12-04)
  function agencyCount(agency) {
    const total = people.filter(p => p.agencies.includes(agency));
    const isIndicted = p => p.records.some(r => r.agency === agency && !r.indictedBy);
    const others = total.filter(p => !isIndicted(p)).map(p => ({ name: p.name, by: (p.records.find(r => r.agency === agency && r.indictedBy) || {}).indictedBy || '다른 기관' }));
    return { total: total.length, indicted: total.length - others.length, others };
  }
  // '박정훈은' / '김 모 씨는' — 이름 끝 받침에 맞춘 조사 (괄호 등으로 끝나면 '은(는)')
  const topic = name => { const c = String(name).trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 ? ((c - 0xAC00) % 28 ? '은' : '는') : '은(는)'; };
  // 칩·출처 창에 쓰는 '숫자에서 뺀 사람' 한 문장: '박정훈은 군검찰이 기소한 재판이라'
  const othersPhrase = others => {
    const by = [...new Set(others.map(o => o.by))].join('·');
    const names = others.map(o => o.name).join('·');
    return `${names}${topic(others[others.length - 1].name)} ${by}이 기소한 재판이라`;
  };

  return {
    people, get, ROOT_ID, AGENCY_TOTALS, agencies, sources: catalogSources,
    linkLabel, linkCases, triedTogether, trialmates, separateTrial, sameTrialRec, search, filterPeople, sharedCases, agencyRoot, othersPhrase,
    byLabel, agencyCount,
  };
})();
