// 지금 재판: 처음 온 독자가 "지금 무슨 재판이 어디까지 왔나"를 먼저 보게
//   다음 선고(그날 선고 모두) · 앞으로 7일 일정(종류 표지) · 최근 판결(그날 판결 모두) → 다음 일정이 가까운 인물 6명
// 일정은 타임라인과 같은 계산(TimelineView.collect)을 써서 두 화면의 내용이 어긋나지 않게 함.
// 같은 날·같은 재판부·같은 사건 선고는 한 항목("윤석열 외 7명"). 카드·줄을 누르면 오른쪽에 재판 상세가 열림.
const NowView = (() => {
  const WEEK = '일월화수목금토';
  const VERDICT = ['acquit', 'final', 'guilty', 'mixed']; // 법원 판단만 (절차·파기환송 제외)
  const daysTo = date => {
    const [y, m, d] = todaySeoul().split('.').map(Number);
    return Math.round((date - new Date(y, m - 1, d)) / 864e5);
  };
  const ddText = n => n === 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`;
  const md = e => `${Number(e.ymd.slice(5, 7))}.${e.ymd.slice(8, 10)}`;
  const who = e => e.people.length > 1 ? `${e.people[0].p.name} 외 ${e.people.length - 1}명` : (e.people[0]?.p.name || '');
  const what = e => TimelineView.tlText(e.text).replace(/\s*예정$/, '');
  const court = e => dropMemo(e.court).split('·')[0].trim();
  // 누르면 그 재판의 첫 피고인 상세 (사건 기일만 공개된 항목은 사람이 없어 누를 수 없음)
  const target = e => e.people[0] ? ` data-id="${esc(e.people[0].p.id)}" data-case-link="${esc(e.people[0].caseId)}"` : '';

  // 짧은 종류 표지: 선고 · 결심 · 공판 · 준비 (달력과 같은 말)
  const kindTag = e => /선고/.test(e.text) ? '선고' : /결심/.test(e.text) ? '결심' : /준비/.test(e.text) ? '준비' : '공판';
  const time = e => e.time?.label || '';
  const faces = (e, n = 5) => `<span class="now-faces" aria-hidden="true">${e.people.slice(0, n).map(v => avatar(v.p, 'ava--sm')).join('')}${e.people.length > n ? `<em>+${e.people.length - n}</em>` : ''}</span>`;
  let last = { agency: 'all', query: '' };
  const recordsIn = (p, agency) => { const rs = agency === 'all' ? p.records : p.records.filter(r => r.agency === agency); return rs.length ? rs : p.records; };

  function render(agency, query) {
    const pane = $('#nowPane');
    if (!pane) return;
    last = { agency, query };
    const events = TimelineView.collect(Model.filterPeople(agency, ''), agency);
    const today = todaySeoul();
    const upcoming = events.filter(e => e.upcoming && e.ymd >= today)
      .map(e => ({ ...e, dd: daysTo(e.date) }))
      .sort((a, b) => a.date - b.date || b.people.length - a.people.length);
    const next = upcoming.find(e => /선고/.test(e.text) && e.people.length) || upcoming.find(e => e.people.length);
    // 3. 다음 선고가 있는 날의 선고를 모두
    const sameDay = next ? upcoming.filter(e => e.ymd === next.ymd && e.people.length && (/선고/.test(next.text) ? /선고/.test(e.text) : e === next)) : [];
    const week = upcoming.filter(e => e.dd <= 7);
    // 5. 가장 최근 판결이 나온 날의 판결을 모두
    const verdicts = events.filter(e => !e.upcoming && e.people.length && VERDICT.includes(TimelineView.kind(e.text, false))).sort((a, b) => b.date - a.date);
    const recentDay = verdicts[0]?.ymd;
    const recent = verdicts.filter(e => e.ymd === recentDay);

    const nextRow = e => `
        <button class="now-main__item"${target(e)}>
          <span class="now-main__h">${esc(who(e))} · ${esc(e.label)}</span>
          <span class="now-main__sub">${esc(e.stage)} ${esc(what(e) || '일정')}${time(e) ? ` <small>${esc(time(e))}</small>` : ''}</span>
          <span class="now-main__row">${faces(e)}<span class="now-main__meta">${esc(e.agency)}${court(e) ? ' · ' + esc(court(e)) : ''}</span><span class="now-main__go" aria-hidden="true">→</span></span>
        </button>`;
    const cardNext = next ? `
      <section class="now-main ${sameDay.length > 1 ? 'is-multi' : ''}" aria-label="다음 선고">
        <p class="now-main__eyebrow">다음 ${/선고/.test(next.text) ? '선고' : '일정'} · ${ddText(next.dd)} · ${esc(next.ymd)} (${WEEK[next.date.getDay()]})${sameDay.length > 1 ? ` · ${sameDay.length}건` : ''}</p>
        ${sameDay.map(nextRow).join('')}
      </section>`
      : `<div class="now-main is-empty"><span class="now-main__eyebrow">다음 선고</span><span class="now-main__sub">기록된 다음 일정이 없습니다.</span></div>`;

    // 4. 앞으로 7일: 줄마다 종류 표지, 선고는 굵게
    const weekItem = e => `
      <li><${e.people.length ? 'button' : 'div'} class="now-week__row ${kindTag(e) === '선고' ? 'is-verdict' : ''}"${target(e)}>
        <span class="now-week__d">${md(e)} ${WEEK[e.date.getDay()]}</span>
        <span class="now-week__t"><em class="now-tag now-tag--${kindTag(e) === '선고' ? 'v' : 'p'}">${kindTag(e)}</em>${e.people.length ? `<b>${esc(who(e))}</b> ` : ''}${esc(e.label)} ${esc(e.stage)}</span>
        <span class="caption">${ddText(e.dd)}</span>
      </${e.people.length ? 'button' : 'div'}></li>`;
    const near = upcoming[0];
    const cardWeek = `
      <section class="now-week">
        <p class="eyebrow">앞으로 7일 · ${week.length}건 <span class="now-week__sum">선고 ${week.filter(e => kindTag(e) === '선고').length} · 그 밖 ${week.filter(e => kindTag(e) !== '선고').length}</span></p>
        ${week.length ? `<ul class="now-week__list">${week.slice(0, 5).map(weekItem).join('')}</ul>`
          : `<p class="now-week__empty">앞으로 7일 안에 잡힌 선고·공판이 없습니다.${near ? `<br><span class="caption">가장 가까운 일정: ${md(near)} (${WEEK[near.date.getDay()]}) ${esc(who(near) || near.label)} ${esc(what(near))}</span>` : ''}</p>`}
        <button class="now-link" data-goto-view="timeline">${week.length > 5 ? `${week.length - 5}건 더 · ` : ''}타임라인에서 모두 보기 →</button>
      </section>`;

    const recentRow = e => { const k = TimelineView.kind(e.text, false); return `
        <button class="now-recent__row"${target(e)}>
          <span class="now-recent__who"><b>${esc(who(e))}</b></span>
          <span class="now-recent__t">${esc(e.stage)} <b class="kind-text kind-text--${k}">${esc(TimelineView.tlText(e.text))}</b></span>
          <span class="caption">${esc(e.label)} · ${esc(e.agency)}</span>
          <span class="now-link" aria-hidden="true">→</span>
        </button>`; };
    const recentBox = recent.length ? `
      <section class="now-recent">
        <p class="eyebrow">최근 판결 · ${esc(recentDay)} (${WEEK[recent[0].date.getDay()]}) · ${recent.length}건</p>
        <div class="now-recent__list">${recent.slice(0, 4).map(recentRow).join('')}</div>
        ${recent.length > 4 ? `<button class="now-link" data-goto-view="timeline">${recent.length - 4}건 더 · 타임라인에서 보기 →</button>` : ''}
      </section>` : '';

    // 2. 인물: 다음 일정이 가까운 순 (줄의 사건도 그 일정의 사건으로). 일정이 없는 사람은 뒤
    const list = Model.filterPeople(agency, query);
    const key = p => ListView.nextOf(p, agency)?.ymd || '9999';
    const sorted = [...list].sort((a, b) => key(a).localeCompare(key(b)));
    const shown = sorted.slice(0, 6);
    pane.innerHTML = `
      <div class="now">
        <div class="now-today">${cardNext}${cardWeek}</div>
        ${recentBox}
        <div class="now-people">
          <div class="now-people__head">
            <h3 class="section-title">${query ? `‘${esc(query)}’ 검색 결과` : '다음 일정이 가까운 인물'}<small>${query ? `${list.length}명 · ` : ''}가까운 일정 순</small></h3>
            ${list.length > shown.length ? `<button class="now-link" data-goto-view="list">${list.length}명 모두 보기 →</button>` : ''}
          </div>
          <div class="now-people__rows">${shown.length ? shown.map(p => ListView.row(p, recordsIn(p, agency), null, { pref: 'next' })).join('') : '<p class="empty">검색 결과가 없습니다.</p>'}</div>
        </div>
        <p class="caption now__fine">일정은 법원이 공지한 기일이며 바뀔 수 있습니다. 법원 판단만 적습니다(구형 제외). ‘미확인’은 무죄나 재판 미진행을 뜻하지 않습니다. 형량은 사건별이며 합산하지 않습니다. 오늘(${today}) 기준으로 계산합니다.</p>
      </div>`;
  }

  // 1. 인물 줄의 '외 N건' 펼치기 (재판 목록과 같은 줄을 쓰므로 여기서도 연결)
  $('#nowPane')?.addEventListener('click', e => {
    const x = e.target.closest('[data-list-expand]');
    if (!x) return;
    const pane = $('#nowPane'), keep = pane.scrollTop, id = x.dataset.listExpand;
    ListView.toggle(id);
    render(last.agency, last.query);
    pane.scrollTop = keep;
    pane.querySelector(`[data-list-expand="${CSS.escape(id)}"]`)?.focus();
  });

  return { render };
})();
