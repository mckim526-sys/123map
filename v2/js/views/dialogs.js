// 관련 보도 모아보기 대화상자
const Dialogs = {
  init() {
    // 특검별 숫자 = 그 특검이 기소한 사람. 아래 덧말은 특검 발표 인원과 다를 때만 그 까닭을 한 문장으로 (2026-12-04 '헷갈린다'는 사용자 의견으로 다시 씀)
    //  · 법인을 뺌 / 출범 전 기소를 넘겨받은 사람을 더함(내란특검). 발표와 같으면(해병대 특검 33명) 덧말 없음 — 같은 날 사용자 요청
    //    (숫자에서 뺀 박정훈 안내도 여기서는 하지 않음. 칩 설명과 창 아래 안내문에만)
    $('#coverage').innerHTML = Model.agencies.map(a => {
      const t = Model.AGENCY_TOTALS[a];
      const c = Model.agencyCount(a);
      const why = [];
      if (t) {
        const [announced, extra, corp = 0] = t;
        const persons = announced - corp;
        if (c.indicted === persons) { if (corp) why.push(`특검 발표 ${announced}명에서 법인 ${corp}곳을 뺀 수`); }
        else if (c.indicted > persons) why.push(`특검 발표 ${announced}명에, 특검 출범 전 검찰·군검찰이 기소해 특검이 넘겨받은 ${c.indicted - persons}명을 더한 수`);
        else why.push(`특검 발표 ${announced}명${corp ? `(법인 ${corp}곳 포함)` : ''}`);
        if (extra) why.push(extra);
      }
      return `<div><b>${c.indicted}</b><span>${esc(a)}</span>${why.length ? `<small>${esc(why.join('. '))}.</small>` : ''}</div>`;
    }).join('');
    // 보도 목록: 모든 재판 기록에 달린 MBC 기사(news)를 주소 기준으로 합쳐 최신순 (2026-11-29)
    //  · 손으로 따로 적던 목록(catalogSources)은 갱신이 늦어 최근 기사가 빠졌으므로, 재판 기록을 기준으로 자동으로 만듦
    //  · 제목·날짜는 재판 기록의 원문 제목·MBC 게시일. 기록에 없고 옛 목록에만 있는 기사도 뒤에 함께(날짜는 제목 앞 "YYYY-MM-DD · ")
    const byUrl = new Map();
    Model.people.forEach(p => p.records.forEach(r => (r.news || []).forEach(n => {
      if (n.url && !byUrl.has(n.url)) byUrl.set(n.url, { date: n.date || '', title: n.title || '', url: n.url });
    })));
    Model.sources.forEach(([title, url]) => {
      if (!url || byUrl.has(url)) return;
      const m = String(title).match(/^(\d{4})-(\d{2})-(\d{2})\s*·\s*/);
      byUrl.set(url, { date: m ? `${m[1]}-${m[2]}-${m[3]}` : '', title: m ? title.slice(m[0].length) : title, url });
    });
    const items = [...byUrl.values()].map(s => ({ ...s, date: s.date.split('-').join('.') }))
      .sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.title.localeCompare(b.title, 'ko'));
    const articleLink = s => `
      <a href="${esc(s.url)}" target="_blank" rel="noopener">
        <time>${esc(s.date || '날짜 미상')}</time><span title="${esc(s.title)}">${esc(s.title)}</span><i aria-hidden="true">↗</i>
      </a>`;
    const limit = 10;
    const rest = items.slice(limit);
    $('#sourceLinks').innerHTML = items.slice(0, limit).map(articleLink).join('') + (rest.length ? `
      <details class="source-more">
        <summary><span class="source-more__show">나머지 ${rest.length}건 펼치기</span><span class="source-more__hide">보도 목록 접기</span></summary>
        <div class="source-more__items">${rest.map(articleLink).join('')}</div>
      </details>` : '');
    $('#sourcesBtn').addEventListener('click', () => {
      const more = $('#sourceLinks').querySelector('.source-more');
      if (more) more.open = false;
      $('#sourcesDialog').showModal();
    });
    $$('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
    // 바깥(배경) 클릭으로 닫기
    $$('dialog.modal').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  },
};
