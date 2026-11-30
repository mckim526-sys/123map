// 재판 상세 (오른쪽 패널 / 모바일 시트 / 나란히 비교 대화상자)
// 흐름: 인물 → 사건 선택 → 사건 요약(상태 + 심급별 결과 타임라인) → 혐의별 판단(접기) → 연결된 인물 → 관련 보도
const DetailView = (() => {
  const panel = $('#detail');
  // 넓은 화면(1101px 이상, 상세가 화면 반): 혐의별 판단을 1심·2심·대법원 표로 바로 · 사건 4건 이상은 한 줄로 접음 (2026-11-30, MBC 판 상세 형식)
  const mq = q => typeof matchMedia === 'function' && matchMedia(q).matches; // (회귀 검사처럼 화면이 없는 곳에서는 좁은 화면 형식)
  const wide = () => mq('(min-width: 1101px)');
  let pickerOpen = false, othersOpen = false, lastPerson = null;

  const section = (title, aside = '', id = '') =>
    `<h3 class="section-title"${id ? ` data-sec="${id}"` : ''}>${title}${aside ? `<small>${aside}</small>` : ''}</h3>`;

  // 판단이 실제로 나온 마지막 심급 ("항소심 판단 전", "판단 미확인" 등은 제외)
  const PENDING = /판단 전|선고 전|미확인|확인 중|대조 중|해당 없음|미도달|없음|취하|^\s*[-–—]?\s*$/;
  const NO_REVIEW = /^(항소|상고)(심)?\s*(없음|없이|취하|포기)/;
  const rulingKind = t => /무죄|공소기각|면소/.test(t) ? 'acquit' : /유죄|징역|벌금/.test(t) ? 'guilty' : 'other';
  const rulingSummary = text => String(text || '').trim().split(/\.(?:\s|$)|\s+[—–-]\s+/, 1)[0];

  function isPendingRuling(text) {
    if (NO_REVIEW.test(rulingSummary(text))) return true;
    if (!PENDING.test(text || '')) return false;
    // 판단 뒤의 확인 메모 때문에 이미 선고된 판단까지 숨기지 않습니다.
    const summary = rulingSummary(text);
    return PENDING.test(summary) || rulingKind(summary) === 'other';
  }

  // 배지에는 결론만 짧게 ("결론 — 이유"의 앞부분. 문장이 길면 핵심 결론으로 줄임)
  function rulingLabel(text) {
    const t = rulingSummary(text);
    if (t.length <= 12) return t;
    if (/파기환송/.test(t)) return '파기환송';
    if (/공소기각/.test(t)) return /유지/.test(t) ? '공소기각 유지' : '공소기각';
    if (/유죄/.test(t) && /무죄/.test(t)) return '일부 유죄';
    if (/무죄/.test(t)) return /확정/.test(t) ? '무죄 확정' : '무죄';
    if (/유죄/.test(t)) return /확정/.test(t) ? '유죄 확정' : '유죄';
    return t;
  }

  function latestRuling(judgments) {
    for (let i = judgments.length - 1; i >= 0; i--) {
      if (!isPendingRuling(judgments[i])) return { stage: i + 1, text: rulingLabel(judgments[i]) };
    }
    return null;
  }

  function relatedPeople(person, agency) {
    return Model.people
      .filter(v => v.id !== person.id && Model.linkLabel(person, v, agency))
      .sort((x, y) => Model.triedTogether(person, y, agency) - Model.triedTogether(person, x, agency));
  }

  // 심급별 결과: 진행 단계(완료·현재·확정·예정)를 결과 목록에 함께 표시
  // 열리지 않은 심급: 앞 심급에서 확정됐거나, 취하·없음·미도달로 적힌 경우
  // ("미도달"은 아직 그 심급에 이르지 않았다는 뜻이라 열리지 않은 것으로 보지 않음 → 진행 전 점선)
  const NOT_HELD = /취하|없음|해당 없음|불필요/;

  // 심급의 날짜 칸에는 "2026.09.11 / 2025고합1602"처럼 사건번호가 섞여 올 때가 있음 → 날짜와 나머지로 나눔
  function splitWhen(raw) {
    const text = String(raw || '').trim();
    const ymd = (text.match(/\d{4}\.\d{2}\.\d{2}/) || [''])[0];
    const planned = /예정/.test(text);
    const rest = text.replace(ymd, '').replace(/예정/, '').replace(/^[\s\/·,]+|[\s\/·,]+$/g, '').trim();
    return { date: ymd ? ymd + (planned ? ' 예정' : '') : '', extra: rest };
  }

  // 상소하지 않아 확정된 날짜는 실제 판단이 나온 심급에 붙입니다.
  function finalityNotice(stages, progress) {
    if (progress.phase !== 'final' || !progress.stage) return null;
    const stage = progress.stage;
    const source = stages.findIndex(([text, , when], i) =>
      i >= stage && NO_REVIEW.test(text || '') && Number(text?.match(/([123])심\s*확정/)?.[1]) === stage && splitWhen(when).date);
    if (source < 0) return null;
    const { date, extra } = splitWhen(stages[source][2]);
    return { source, date, label: /보도/.test(extra) ? '확정 확인 보도' : '확정일' };
  }

  // 대법원이 파기환송한 사건인가 (선고가 나온 경우만 — '예정'이면 아님)
  const isRemanded = record => /파기[·\s]*환송/.test(record.stages?.[2]?.[0] || '') && !/예정/.test(record.stages?.[2]?.[2] || '');

  function verdictTimeline(record) {
    const prog = Progress.of(record);
    const finality = finalityNotice(record.stages, prog);
    const remand = isRemanded(record); // 1·2심·대법원은 모두 끝남 → '현재'는 아래 환송심 일정에 붙임
    const rows = [0, 1, 2].map(i => {
      const s = record.stages[i] || ['', '', ''];
      const n = i + 1;
      let state = remand ? 'done' : prog.stage === null ? 'unknown' : n < prog.stage ? 'done' : n === prog.stage ? (prog.phase === 'final' ? 'final' : 'current') : 'todo';
      if ((prog.phase === 'final' && n > prog.stage) || (state !== 'final' && state !== 'current' && NOT_HELD.test(s[0] || ''))) state = 'skip';
      return { s, n, state };
    });
    // 이음선: 다음 심급이 실제로 열렸을 때만 (열린 심급 → 실선, 아직 진행 전 → 점선, 열리지 않음 → 끊김)
    const items = rows.map(({ s, n, state }, i) => {
      const next = rows[i + 1];
      const link = !next || next.state === 'skip' ? '' : ['done', 'current', 'final'].includes(next.state) ? 'link-on' : 'link-pending';
      const tag = { current: '현재', final: '확정' }[state];
      const when = splitWhen(s[2]);
      const view = stageView(record.stages, n - 1);
      if (view.filed) { when.date = `${view.filed} ${when.date}`; when.extra = when.extra.replace(/^(상고|항소)\s*(제기|제출)$/, ''); } // '대법원 상고 2026.10.22'
      const court = view.quiet ? '' : [view.court, when.extra].filter(Boolean).join(' · '); // 사건번호는 재판부 줄 끝으로
      return `
        <li class="verdict__item is-${state} ${link}"${n === prog.stage ? ' aria-current="step"' : ''}>
          <span class="verdict__mark" aria-hidden="true">${state === 'done' ? '✓' : n}</span>
          <div class="verdict__text">
            <p class="verdict__stage">${stageName(n)}${when.date && finality?.source !== i ? ` <time>${esc(when.date)}</time>` : ''}${tag ? `<span class="verdict__tag">${tag}</span>` : ''}</p>
            <b class="verdict__result${view.text === '—' ? ' is-dash' : ''}">${esc(view.text || '기록 없음')}</b>
            ${court ? `<span class="verdict__court">${esc(court)}</span>` : ''}
            ${finality && n === prog.stage ? `<span class="verdict__court">${finality.label} <time>${esc(finality.date)}</time></span>` : ''}
          </div>
        </li>`;
    }).join('');
    return `<ol class="verdict" aria-label="심급별 결과 · ${esc(prog.label)}">${items}</ol>`;
  }

  function additionalSchedule([text, court, date, stage, scope], current = false) {
    const label = (text || '').trim();
    const when = (date || '').trim();
    const dateTime = when.match(/\b\d{1,2}:\d{2}\b/)?.[0];
    const courtParts = (court || '').split(/\s*·\s*/).filter(Boolean);
    // 오래된 기록에서는 공판 시간이 재판부 뒤에 적혀 있을 수 있습니다.
    const last = courtParts[courtParts.length - 1] || ''; // .at()은 옛 아이폰 사파리(15.4 미만)에 없음
    const courtTime = /^\d{1,2}:\d{2}$/.test(last) && (!dateTime || dateTime === last) ? courtParts.pop() : '';
    const dateLabel = [when.replace(/\s*예정$/, ''), !dateTime && courtTime].filter(Boolean).join(' ');
    const event = [stage && !label.startsWith(stage) ? stage : '', label,
      /예정$/.test(when) && !label.includes('예정') ? '예정' : ''].filter(Boolean).join(' ');
    const summary = esc([dateLabel, event].filter(Boolean).join(' · ')) + (current ? ' <span class="verdict__tag">현재</span>' : '');
    return `<div class="case-schedule caption">
      ${courtParts.length ? `<details><summary>${summary}</summary><p>${esc(courtParts.join(' · '))}</p></details>` : `<p>${summary}</p>`}
      ${scope === 'case' ? '<p>사건 기일 · 출석 대상 미확인</p>' : ''}
    </div>`;
  }

  function chargeList(record) {
    return record.charges.map((c, k) => {
      const last = latestRuling(c.judgments);
      return `
      <details class="charge"${k === 0 ? ' open' : ''}>
        <summary class="charge__head">
          <span class="charge__name">${esc(c.name)}</span>
          <span class="charge__latest charge__latest--${last ? rulingKind(last.text) : 'none'}">${last ? `${stageName(last.stage)} ${esc(last.text)}` : '판단 전'}</span>
        </summary>
        <div class="charge__body">
          <div class="charge__act"><span class="field-label">기소 내용</span><p>${esc(c.act)}</p></div>
          <dl class="charge__rulings">${c.judgments.map((j, i) => {
            const pending = isPendingRuling(j);
            return `<div class="ruling${pending ? ' is-pending' : ''}"><dt>${stageName(i + 1)}</dt><dd>${pending ? '—' : esc(j)}</dd></div>`;
          }).join('')}</dl>
        </div>
      </details>`;
    }).join('');
  }

  function newsCard(n) {
    return `
      <a class="news-card" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(n.title)} (${esc(n.publisher || 'MBC')} ${esc(n.date)}, 새 창)">
        <span class="news-card__meta">${esc(n.date)}</span>
        <b class="news-card__title" title="${esc(n.title)}">${esc(n.title)}</b>
      </a>`;
  }

  function expandableList(cards, limit, unit, listClass) {
    const list = items => `<div class="${listClass}">${items.join('')}</div>`;
    const extra = cards.slice(limit);
    return list(cards.slice(0, limit)) + (extra.length ? `
      <details class="detail-more">
        <summary>
          <span class="detail-more__expand">${extra.length}${unit} 더 보기</span>
          <span class="detail-more__collapse">접기</span>
        </summary>
        ${list(extra)}
      </details>` : '');
  }

  // 다가오는 일정: 이 사람의 모든 사건에서 오늘(서울) 이후 '예정'인 심급 칸·추가 일정(next)
  //  · 독자가 가장 묻는 '다음 선고는 언제'를 상세 맨 위에서 바로 보이게 (대표 재판이 아닌 사건의 선고도 놓치지 않게)
  const DATE_RE = /\d{4}\.\d{2}\.\d{2}/;
  const WEEKDAY = '일월화수목금토';
  function kindOf(text) {
    const parts = String(text || '').split(/\s*·\s*/);
    const seg = parts.find(x => /예정/.test(x)) || parts[0] || '';
    return seg.replace(/\s*예정.*$/, '').replace(/^다음\s*/, '').trim() || '재판';
  }
  function upcoming(person) {
    const today = todaySeoul(), out = [];
    const add = (r, s, stage) => {
      const d = (String(s[2] || '').match(DATE_RE) || [])[0];
      if (!d || d < today || !/예정/.test(`${s[0] || ''} ${s[2] || ''}`)) return;
      const src = `${String(s[2] || '').replace(DATE_RE, '')} · ${s[1] || ''}`;
      const time = (src.match(/\b\d{1,2}:\d{2}\b/) || src.match(/오전|오후/) || [''])[0];
      out.push({ r, d, time, stage, kind: kindOf(s[0]) });
    };
    person.records.forEach(r => {
      (r.stages || []).forEach((s, i) => Array.isArray(s) && add(r, s, stageName(i + 1)));
      (r.next || []).forEach(n => Array.isArray(n) && add(r, n, n[3] || ''));
    });
    return out.sort((a, b) => a.d.localeCompare(b.d) || a.time.localeCompare(b.time));
  }
  const dayLabel = d => {
    const [y, m, dd] = d.split('.').map(Number);
    return `${m}.${dd}(${WEEKDAY[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]})`;
  };
  // 가장 가까운 일정 하나 + (그게 선고가 아니면) 가장 가까운 선고 하나
  function nextUp(person, record) {
    const all = upcoming(person);
    if (!all.length) return '';
    const first = all[0], verdict = all.find(x => /선고/.test(x.kind));
    const pick = verdict && verdict !== first ? [first, verdict] : [first];
    return `<section class="next-up" aria-label="다가오는 일정">
      <p class="next-up__label">다가오는 일정</p>
      <ul>${pick.map(x => {
        const what = `<b>${dayLabel(x.d)}${x.time ? ` ${esc(x.time)}` : ''}</b><span>${esc([x.stage, x.kind].filter(Boolean).join(' '))}</span>`;
        const here = x.r.id === record.id;
        return `<li>${here ? `<span class="next-up__item is-here">${what}<em>이 재판</em></span>`
          : `<button class="next-up__item" data-case="${esc(x.r.id)}" aria-label="${esc(`${dayLabel(x.d)} ${x.stage} ${x.kind} · ${x.r.label} 재판 보기`)}">${what}<em>${esc(x.r.label)}</em><i aria-hidden="true">›</i></button>`}</li>`;
      }).join('')}</ul>
    </section>`;
  }
  // 상태 배지: 날짜('M월 D일')가 없으면 그 재판의 가장 가까운 예정 일정을 붙여 기록마다 같은 모양으로
  function statusWithDate(person, record) {
    const status = String(record.status || '');
    if (/\d{1,2}월\s*\d{1,2}일/.test(status)) return status;
    const x = upcoming(person).find(u => u.r.id === record.id);
    if (!x) return status;
    const [, m, d] = x.d.split('.').map(Number);
    return `${status ? status + ' · ' : ''}${m}월 ${d}일 ${x.kind} 예정`;
  }
  // 사건 칩에 붙일 선고 날짜 (오늘 이후 '선고 예정'이 있는 사건만)
  function dueOf(person) {
    const due = {};
    upcoming(person).forEach(x => { if (/선고/.test(x.kind) && !due[x.r.id]) due[x.r.id] = `${dayLabel(x.d).replace(/\(.\)$/, '')} 선고`; });
    return due;
  }

  // 이 재판 피고인: 함께 재판받는 사람(같은 재판)과 같은 사건 별도 재판 사람의 최근 판단·다음 일정을 한 표로 (2026-11-29)
  //  · '누가 몇 년 받았나'를 한 곳에서 — 한 사람씩 눌러 보지 않아도 되게. 줄을 누르면 그 사람의 같은 재판 상세
  const VERDICT_RE = /징역|금고|벌금|무죄|유죄|공소기각|집행유예|선고유예|무기|사형|면소|기각/;
  function latestOf(rec) {
    let out = null;
    (rec.stages || []).forEach((s, i) => {
      if (Array.isArray(s) && VERDICT_RE.test(s[0] || '') && !/예정|확인 중|미확인/.test(`${s[0]} ${s[2] || ''}`)) out = { stage: stageName(i + 1), text: s[0] };
    });
    return out;
  }
  function defendants(person, record) {
    const co = [...Model.trialmates(person, record)].map(id => Model.get(id)).filter(v => v && v.id !== person.id);
    const sep = Model.separateTrial(person, record).map(id => Model.get(id)).filter(v => v && !co.includes(v));
    if (!co.length && !sep.length) return '';
    const all = [person, ...co, ...sep].map(v => {
      const self = v.id === person.id, rel = sep.includes(v);
      const rec = self ? record : rel ? v.records.find(o => (o.related || []).includes(person.id)) : Model.sameTrialRec(person, record, v);
      const nx = rec && upcoming({ records: [rec] })[0];
      return { v, self, rel, rec, last: rec && latestOf(rec), next: nx ? `${dayLabel(nx.d)} ${nx.kind}` : '' };
    });
    // 함께 재판받는 사람이 모두 같은 날 같은 일정이면(병합 재판의 선고 등) 줄마다 되풀이하지 않고 제목 옆에 한 번 (별도 재판 줄은 각자)
    const same = all.filter(x => !x.rel);
    const shared = same.length > 1 && same.every(x => x.next && x.next === same[0].next) ? same[0].next : '';
    const row = ({ v, self, rel, rec, last, next }) => {
      const body = `${avatar(v, 'ava--sm')}<span class="codef__who"><b>${esc(v.name)}</b><small>${esc(v.role || '')}</small></span>
        <span class="codef__v"><b class="${last ? '' : 'is-pending'}">${last ? `${esc(last.stage)} ${esc(last.text)}` : '선고 전'}</b>${next && (rel || !shared) ? `<small>다음 ${esc(next)}</small>` : ''}</span>`;
      if (self || !rec) return `<div class="codef${self ? ' is-self' : ''}${rel ? ' is-rel' : ''}">${body}<i aria-hidden="true"></i></div>`;
      return `<button class="codef${rel ? ' is-rel' : ''}" data-id="${esc(v.id)}" data-case-link="${esc(rec.id)}" aria-label="${esc(v.name)} · ${esc(last ? last.stage + ' ' + last.text : '선고 전')} · ${esc(v.name)}의 같은 재판 보기">${body}<i aria-hidden="true">›</i></button>`;
    };
    const rows = all.filter(x => !x.rel).map(row), sepRows = all.filter(x => x.rel).map(row);
    return `<section class="codefs" aria-label="이 재판 피고인">
      ${section('이 재판 피고인', `${co.length ? `${co.length + 1}명` : '단독'}${sep.length ? ` · 별도 재판 ${sep.length}명` : ''}${shared ? ` · 다음 ${esc(shared)}` : ''}`, 'codef')}
      ${expandableList(rows, 8, '명', 'codef-list')}
      ${sepRows.length ? `<p class="codef-sep">같은 사건 · 별도 재판</p>${expandableList(sepRows, 6, '명', 'codef-list')}` : ''}
    </section>`;
  }

  // 이 재판에 나온 법률 용어 풀이 (terms.js) — 접어 두고 누르면 펼침
  function termBox(record) {
    const found = typeof termsIn === 'function' ? termsIn(record) : [];
    if (!found.length) return '';
    return `<details class="detail-terms">
      <summary>이 재판에 나온 용어<small>${found.length}개 · ${esc(found.slice(0, 3).map(t => t[0]).join(' · '))}${found.length > 3 ? ' …' : ''}</small></summary>
      <dl>${found.map(([k, , d]) => `<dt>${esc(k)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>
      <p class="caption">이해를 돕는 쉬운 풀이입니다. 정확한 법적 의미는 법령과 판결문을 따릅니다.</p>
    </details>`;
  }

  const profile = (person, record) => `
    <header class="profile">
      ${portrait(person)}
      <div>
        <h2 class="profile__name">${esc(person.name)}</h2>
        <p class="profile__role">${esc(person.role)}</p>
        <p class="profile__agencies">${person.agencies.map(esc).join(' · ')}</p>
      </div>
    </header>`;

  // 오른쪽 패널 본문
  function markup(person, record, agency) {
    const related = relatedPeople(person, agency);
    const news = record.news || [];

    const byAgency = Model.agencies.map(a => [a, person.records.filter(r => r.agency === a)])
      .concat([['기타', person.records.filter(r => !Model.agencies.includes(r.agency))]])
      .filter(([, rs]) => rs.length);
    const due = dueOf(person);
    // 휴대폰은 칩을 한 줄 가로 스크롤로(.case-scroll) → 반 높이 시트에서도 사건 칩 아래 재판 내용이 보이게
    const groups = `<div class="case-scroll">${byAgency.map(([a, rs]) => `
          <div class="case-group">
            <span class="case-group__label">${esc(a)}</span>
            <div class="case-tabs" role="tablist" aria-label="${esc(a)} 사건">${rs.map(r =>
              `<button role="tab" aria-selected="${r.id === record.id}" data-case="${esc(r.id)}" class="${r.id === record.id ? 'is-active' : ''}">${esc(r.label)}${due[r.id] ? ` <small class="case-tabs__due">${esc(due[r.id])}</small>` : ''}</button>`).join('')}</div>
          </div>`).join('')}</div>`;
    // 데스크톱에서 사건 4건 이상: '사건 N건 · 지금 보는 사건 · 다른 사건 보기 ▾' 한 줄로 접음 (같은 사람의 다른 사건을 골라도 펼친 채)
    const fold = mq('(min-width: 761px)') && person.records.length >= 4;
    const tabs = person.records.length < 2 ? '' : fold ? `
      <details class="case-picker case-picker--fold"${pickerOpen ? ' open' : ''}>
        <summary class="case-picker__sum"><span class="field-label">사건 ${person.records.length}건</span><b>${esc(record.label)}</b><span class="case-picker__more">다른 사건 보기</span></summary>
        <div class="case-picker__body">${groups}</div>
      </details>` : `
      <section class="case-picker" aria-label="사건 선택">
        <p class="field-label">사건 ${person.records.length}건</p>
        ${groups}
      </section>`;

    // 누르면 그 사람 중심으로 관계도가 바뀌고, 상세에는 그 사람의 같은 사건 기록(지금 보는 재판 → 칩에 적힌 사건 순)이 열림
    // '이 재판 피고인' 표에 나온 사람(같은 재판·같은 사건 별도 재판)은 빼고, 나머지는 '그 밖에 연결된 인물'로 접어 둠 (2026-11-30)
    const inTable = new Set([...Model.trialmates(person, record), ...Model.separateTrial(person, record)]);
    const people = related.filter(v => !inTable.has(v.id)).map(v => {
      const co = Model.triedTogether(person, v, agency);
      const link = Model.linkCases(person, v, agency)[0];
      const rec = Model.sameTrialRec(person, record, v) || link?.records.find(x => x.person.id === v.id)?.record;
      return `<button class="person-chip ${co ? 'is-co' : ''}" data-id="${esc(v.id)}"${rec ? ` data-case-link="${esc(rec.id)}"` : ''}
        aria-label="${esc(v.name)} 중심으로 보기 (${co ? '함께 기소 · ' : ''}${esc(Model.linkLabel(person, v, agency))})">
        ${avatar(v, 'ava--sm')}<b>${esc(v.name)}</b><span>${co ? '함께 기소 · ' : ''}${esc(Model.linkLabel(person, v, agency))}</span></button>`;
    });

    return `
      ${profile(person, record)}
      ${nextUp(person, record)}
      ${tabs}
      <section class="case-card" data-sec="verdict">
        <p class="eyebrow">${esc(record.agency)}</p>
        <h3 class="case-card__title">${esc(record.title)}</h3>
        <div class="case-card__meta">
          <span class="badge">${esc(statusWithDate(person, record))}</span>
          ${record.lastChecked ? `<span class="caption">정보 확인 ${esc(record.lastChecked)}</span>` : ''}
        </div>
        ${verdictTimeline(record)}
        ${(record.next || []).map((n, k) => additionalSchedule(n, isRemanded(record) && k === (record.next || []).findIndex(x => /환송/.test((x[3] || '') + (x[0] || ''))))).join('')}
        ${wide() ? '' : '<button class="btn btn--secondary btn--block" data-compare>재판부별 판단</button>'}
      </section>
      ${defendants(person, record)}
      ${wide() ? `${section('혐의별 판단', `${record.charges.length}건 · 1심·2심·대법원 나란히`, 'charges')}${compareTable(record)}`
        : `${section('혐의별 판단', `${record.charges.length}건 · 눌러서 펼치기`, 'charges')}
      <div class="stack">${chargeList(record)}</div>`}
      ${record.note ? `<p class="callout">${esc(record.note)}</p>` : ''}
      ${termBox(record)}
      ${people.length ? `<div class="detail-people" data-sec="people">
        <details class="people-more"${othersOpen ? ' open' : ''}>
          <summary class="people-more__sum"><b>그 밖에 연결된 인물</b><span class="people-more__n">${people.length}명</span><span class="caption">다른 사건의 공동 피고인 · 별도 재판 · 가족 등 관계 · 누르면 그 사람 재판</span><span class="people-more__go">펼치기</span></summary>
          <div class="person-chips">${people.join('')}</div>
        </details>
        <p class="caption people-note">함께 기소·재판받거나 가족인 관계를 뜻하며, 공모나 유죄를 뜻하지 않습니다.</p>
      </div>` : ''}
      ${section('관련 보도', `MBC · ${news.length}건`, 'news')}
      ${news.length ? expandableList(news.map(newsCard), 5, '건', 'news-list') : '<p class="caption">연결할 보도를 확인하고 있습니다.</p>'}
      <div class="detail__fineprint">
        <p class="caption">‘미확인’은 무죄나 재판 미진행을 뜻하지 않습니다. 사건별 확인 시점이 다르며, 형량을 다른 사건과 합산하지 않습니다.</p>
      </div>`;
  }

  function show(person, record, agency) {
    // 같은 사람의 다른 사건을 고르면 펼쳐 둔 사건 목록·'그 밖에 연결된 인물'을 그대로 둠
    pickerOpen = person.id === lastPerson && !!panel.querySelector('.case-picker--fold[open]');
    othersOpen = person.id === lastPerson && !!panel.querySelector('.people-more[open]');
    lastPerson = person.id;
    // 머리 줄은 닫기(×)만 — '재판 기록 · 이름', 공유, '판결·혐의·보도' 바로가기는 2026-11-29 사용자 요청으로 삭제
    //  (휴대폰은 위에 시트 손잡이가 있고, 닫기는 오른쪽 위에 떠 있어 스크롤해도 보임)
    panel.innerHTML = `
      <div class="detail__bar">
        <button class="sheet-handle" data-sheet-toggle aria-label="상세 크게 보기 / 작게 보기" aria-expanded="${document.body.classList.contains('sheet-full')}"><i></i></button>
        <button class="icon-btn detail__close" data-close-detail aria-label="재판 상세 닫기">×</button>
      </div>
      <div class="detail__body">${markup(person, record, agency)}</div>`;
    panel.scrollTop = 0;
    // 화면 낭독기에는 패널 전체가 아니라 무엇이 열렸는지 한 줄만 (index.html #detailStatus)
    const status = document.getElementById('detailStatus');
    if (status) status.textContent = `${person.name} · ${record.title} 재판 상세`;
    // 휴대폰 사건 칩 한 줄: 고른 사건이 보이게 가로로 맞춤
    const row = panel.querySelector('.case-scroll'), act = row && row.querySelector('.is-active');
    if (act && row.scrollWidth > row.clientWidth) {
      const group = act.closest('.case-group'), anchor = group && group.querySelector('[data-case]') === act ? group : act; // 특검 첫 사건이면 특검 이름부터
      row.scrollLeft += anchor.getBoundingClientRect().left - row.getBoundingClientRect().left - 16;
    }
  }

  // 나란히 비교: 혐의(행) × 심급(열) 표 (넓은 화면은 상세 안에 바로, 좁은 화면은 '재판부별 판단' 창)
  function compareTable(record) {
    const stages = [0, 1, 2].map(i => record.stages[i] || ['', '', '']);
    const prog = Progress.of(record), finality = finalityNotice(stages, prog);
    const head = stages.map((s, i) => {
      const w = splitWhen(s[2]), v = stageView(stages, i);
      if (v.filed && w.date) w.date = `${v.filed} ${w.date}`;
      return `<th scope="col"><span>${stageName(i + 1)}${w.date && finality?.source !== i ? ` · ${esc(w.date)}` : ''}</span><b>${esc(v.text || '기록 없음')}</b>${!v.quiet && v.court ? `<small>${esc(v.court)}</small>` : ''}${finality && i + 1 === prog.stage ? `<small>${finality.label} ${esc(finality.date)}</small>` : ''}</th>`;
    }).join('');
    const rows = record.charges.map(c => `
      <tr>
        <th scope="row"><b>${esc(c.name)}</b><span>${esc(c.act)}</span></th>
        ${[0, 1, 2].map(i => {
          const j = c.judgments[i] || '';
          const pending = isPendingRuling(j);
          return `<td class="${pending ? 'is-pending' : 'is-' + rulingKind(rulingSummary(j))}" data-stage="${stageName(i + 1)}">${pending ? '—' : esc(j || '—')}</td>`;
        }).join('')}
      </tr>`).join('');
    return `
      <div class="compare-wrap">
        <table class="compare">
          <thead><tr><th scope="col">혐의</th>${head}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }
  function compare(person, record) {
    $('#compareEyebrow').textContent = `${person.name} · ${record.agency} · 재판부별 판단`;
    $('#compareTitle').textContent = record.title;
    $('#compareBody').innerHTML = `${compareTable(record)}
      ${record.note ? `<p class="callout">${esc(record.note)}</p>` : ''}`;
    $('#compareDialog').showModal();
  }

  return { show, compare, markup };
})();
