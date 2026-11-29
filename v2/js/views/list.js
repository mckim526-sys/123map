// 재판 목록: 한 줄에 "누가 · 어떤 사건 · 최근 판단 · 어디까지" 를 훑어볼 수 있게
const ListView = (() => {
  const PENDING = /미확인|확인 중|대조 중|해당 없음|미도달|예정/;
  const VERDICT = /징역|금고|벌금|무죄|유죄|공소기각|집행유예|선고유예|무기|사형|면소|기각|확정/; // 법원 판단만 (심리·공판 등 절차 제외)

  function summary(rec) {
    const stages = rec.stages || [];
    let latest = null;
    stages.forEach((s, i) => { if (VERDICT.test(s[0] || '') && !PENDING.test(s[0]) && !/예정/.test(s[2] || '')) latest = { n: i + 1, s }; });
    const next = stages.find(s => /예정/.test(s[2] || ''));
    return { prog: Progress.of(rec), latest, next };
  }

  function stageCell(prog) {
    const bars = [1, 2, 3].map(n => {
      const st = prog.stage === null ? '' : n < prog.stage ? 'is-done' : n === prog.stage ? (prog.phase === 'final' ? 'is-final' : 'is-current') : '';
      return `<i class="${st}"></i>`;
    }).join('');
    const label = prog.stage === null ? '확인 중'
      : `${stageName(prog.stage)} ${{ final: '확정', ongoing: '진행 중', decided: '선고' }[prog.phase] || ''}`;
    return `<span class="row__stage"><span class="mini-steps" aria-hidden="true">${bars}</span><span class="caption">${esc(label)}</span></span>`;
  }

  function row(p, records, sel, { searchResult = false, caseMatch = false } = {}) {
    // 대표 사건: 선택한 특검의 사건 → 내란 본류 → 첫 사건
    const rec = records.find(r => r.family === 'main') || records[0];
    const on = sel?.id === p.id && (!caseMatch || sel.caseId === rec.id);
    const { prog, latest, next } = summary(rec);
    const ymd = t => (String(t || '').match(/\d{4}\.\d{2}\.\d{2}/) || [''])[0]; // 사건번호 등 부가 정보 제외
    // 확정 문구에 형량이 없으면('상고 기각 · 원심 확정') 앞 심급 형량으로 '○○ 확정', 원래 문구는 아래 줄에
    const fin = latest ? finalVerdict(rec.stages || [], latest.n - 1) : null;
    const how = fin?.note ? `${latest.n === 3 && /^상고\s?기각/.test(fin.note) ? '대법원 ' : ''}${fin.note}` : '';
    const when = [how, ymd(latest?.s[2]), next && ymd(next[2]) ? `다음 ${ymd(next[2])}` : ''].filter(Boolean).join(' · ');
    return `
      <button class="row ${on ? 'is-selected' : ''}" data-id="${esc(p.id)}" data-case-link="${esc(rec.id)}"${searchResult ? ' data-search-result' : ''}${on ? ' aria-current="true"' : ''}>
        <span class="row__who">${avatar(p, 'ava--md')}<span class="row__name"><b>${esc(p.name)}</b><span class="caption">${esc(p.role)}</span></span></span>
        <span class="row__case"><b>${esc(rec.label)}${records.length > 1 ? ` <span class="caption">외 ${records.length - 1}건</span>` : ''}</b><span class="caption">${esc(rec.agency)}</span></span>
        <span class="row__verdict ${latest ? '' : 'is-pending'}"><b>${latest ? (fin.note ? esc(fin.main) : `${stageName(latest.n)} ${esc(fin.main)}`) : '선고 전'}</b><span class="caption">${esc(when || '일정 확인 중')}</span></span>
        ${stageCell(prog)}
        <span class="row__go" aria-hidden="true">›</span>
      </button>`;
  }

  // 결과 요약 줄: 대표 사건의 최근 판단으로 나눈 인원 · 누르면 그 사람만 (다시 누르면 전체) (2026-11-29)
  //  · 서로 겹치지 않게 확정 → 선고 전 → 파기환송 → 무죄 → 유죄 순으로 하나에만 넣음 ('확정'은 유죄·무죄 확정 모두)
  // 칩 순서: 확정 → 유죄 → 무죄 → 파기환송 → 선고 전 (2026-11-29 사용자 요청)
  const OUTCOMES = [['final', '확정'], ['guilty', '유죄 선고'], ['acquit', '무죄 선고'], ['remand', '파기환송'], ['pending', '선고 전']];
  function outcomeOf(rec) {
    const { prog, latest } = summary(rec);
    const t = latest ? String(latest.s[0] || '') : '';
    if (prog.phase === 'final') return 'final';
    if (!latest) return 'pending';
    if (/파기/.test(t)) return 'remand';
    if (/무죄|공소기각|면소/.test(t) && !/유죄|징역|금고|벌금/.test(t)) return 'acquit';
    return 'guilty';
  }
  const repOf = records => records.find(r => r.family === 'main') || records[0];
  let outcome = '', lastArgs = [];
  $('#listPane').addEventListener('click', e => {
    const b = e.target.closest('[data-outcome]');
    if (!b) return;
    outcome = outcome === b.dataset.outcome ? '' : b.dataset.outcome;
    render(...lastArgs);
    $(`[data-outcome="${outcome || b.dataset.outcome}"]`, $('#listPane'))?.focus();
  });

  // sel: 선택한 인물 { id, caseId } 또는 null → 해당 행을 강조
  function render(list, agency = 'all', sel = null, search = null) {
    lastArgs = [list, agency, sel, search];
    const searching = Boolean(search?.query);
    const entries = searching ? [] : list.map(person => {
      const records = agency === 'all' ? person.records : person.records.filter(r => r.agency === agency);
      const use = records.length ? records : person.records;
      return { person, records: use, kind: outcomeOf(repOf(use)) };
    });
    const count = k => entries.filter(x => x.kind === k).length;
    if (outcome && !count(outcome)) outcome = ''; // 특검을 바꿔 그 갈래가 비면 전체로
    const rows = searching ? search.entries.map(({ person, personMatch, records }) => personMatch
      ? row(person, records, sel, { searchResult: true })
      : records.map(rec => row(person, [rec], sel, { searchResult: true, caseMatch: true })).join(''))
      : entries.filter(x => !outcome || x.kind === outcome).map(x => row(x.person, x.records, sel));
    const sum = searching || !entries.length ? '' : `<div class="list-sum" role="group" aria-label="최근 판단으로 거르기">
      ${OUTCOMES.filter(([k]) => count(k)).map(([k, label]) => `<button data-outcome="${k}" aria-pressed="${outcome === k}" class="${outcome === k ? 'is-active' : ''}">${label}<b>${count(k)}</b></button>`).join('')}
      ${outcome ? `<span class="list-sum__note">${count(outcome)}명 · 다시 누르면 전체 ${entries.length}명</span>` : ''}
    </div>`;
    // 표 머리는 위에 고정
    const head = rows.length ? `<div class="list-head" aria-hidden="true"><span>인물</span><span>${searching ? '사건' : '대표 사건'}</span><span>최근 판단</span><span>진행 <small>1심·2심·대법원</small></span><span></span></div>` : '';
    $('#listPane').innerHTML = sum + head
      + (rows.length ? rows.join('') : '<p class="empty">검색 결과가 없습니다.</p>');
  }

  return { render, outcomeOf };
})();
