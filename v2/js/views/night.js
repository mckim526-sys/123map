// 그날 밤: 2024.12.3 밤 사건을 장소별로. 위치는 관계를 보여 주는 개략도이고, 시각·내용은 1심 판결문과 공소장만 따릅니다(언론 기사 인용 없음).
// 구성: 지도가 영역 전체를 채우고, 왼쪽 빈자리에 지금 장면을 겹쳐 둠. 아래는 시간 막대 하나.
const NightView = (() => {
  // 서울중앙지법 2026.2.19 선고 2025고합129 등. 쪽수는 법원 공개 판결문에 인쇄된 번호를 따릅니다.
  const SRC = { verdict: '1심 판결문 요약', indict: '특검 공소사실과 1심 판단' };
  const sourceText = event => `${SRC[event.src]} · 2025고합129 등 · ${event.pages}쪽`;
  // [id, 이름, 설명, 경도, 위도, 보조지도, 이어지는 재판 [인물id, 재판id]…]
  const PLACES = [
    ['office', '용산 대통령실', '국무회의·계엄 선포', 126.9773, 37.5321, null, [['yoon', 'yoon-main'], ['p62', 'case67'], ['p56', 'case71'], ['p68', 'case78'], ['p63', 'case69']]],
    ['jcs', '국방부·합참', '계엄사령부 지휘', 126.9812, 37.5297, null, [['kim', 'kim-main'], ['audit-129', 'military-main-audit-129']]],
    ['assembly', '국회', '봉쇄·진입·해제 의결', 126.9145, 37.5317, null, [['cho', 'cho-main'], ['p29', 'military-main-p29'], ['audit-131', 'field-audit-131'], ['p76', 'case138']]],
    ['safehouse', '삼청동 안가', '비상대권 언급 · 경찰 수뇌부 호출', 126.9822, 37.5858, null, [['cho', 'cho-main'], ['p64', 'case72'], ['p65', 'case73']]],
    ['residence', '한남동 관저', '사령관들과 식사', 127.0040, 37.5370, null, [['yoon', 'yoon-main'], ['kim', 'kim-main'], ['p21', 'military-main-p21'], ['audit-130', 'military-main-audit-130'], ['p29', 'military-main-p29']]],
    ['nec', '과천 중앙선관위', '계엄군 진입', 0.24, 0.48, 'gwacheon', [['p74', 'military-main-p74'], ['audit-134', 'field-audit-134']]],
    ['dsc', '과천 방첩사령부', '체포조 편성', 0.76, 0.72, 'gwacheon', [['p21', 'military-main-p21'], ['audit-133', 'field-audit-133']]],
    ['burger', '안산 롯데리아', '‘햄버거 회동’', 0.5, 0.58, 'ansan', [['noh', 'noh-main'], ['audit-138', 'burger-audit-138'], ['p74', 'moon-list']]],
  ].map(([id, name, sub, x, y, inset, cases]) => ({id, name, sub, x, y, inset, cases}));
  const P = Object.fromEntries(PLACES.map(p => [p.id, p]));
  // 이름표 위치: 가까운 점끼리 겹치지 않게 [x, y, 정렬]
  const LABEL = {residence: [-18, -14, 'end'], office: [-20, -30, 'end'], jcs: [16, 30, 'start'], burger: [0, 34, 'middle'], nec: [0, 38, 'middle'], dsc: [0, -24, 'middle']};
  // 본문은 요약문 또는 [주체·기록, 설명, 판결문 인용(선택)] 목록입니다.
  const EVENTS = [
    ['before', '2024.3.29쯤', 'safehouse', '삼청동 안가 회동', [
      ['특검 공소사실', '특검은 3월 29일쯤 윤석열 당시 대통령이 비상대권과 군의 역할을 언급했다고 기소했습니다.'],
      ['1심 재판부 판단', '모임 시기를 3월 말~4월 초로 보고 비상대권과 비상조치의 필요성을 언급한 취지를 인정했습니다. 군이 나서야 한다거나 비상계엄이 필요하다는 말은 증거가 부족해 인정하기 어렵다고 판단했습니다.'],
    ], 'indict', '709~710, 1094'],
    ['before', '2024.10.1', 'residence', '관저 만찬의 비상대권 언급', '1심 재판부는 국군의 날 행사 뒤 한남동 관저에서 윤 대통령이 김용현·여인형·곽종근·이진우와 식사하며 언론·노동계 일부를 비판하고, 비상대권 행사가 필요하다는 취지로 말했다고 봤습니다.', 'verdict', '14, 715~716'],
    ['before', '2024.11.17', 'burger', '선관위 임무 준비를 둘러싼 회동', [
      ['1심 재판부 판단', '노상원이 김용현 장관을 만난 뒤 안산 롯데리아에서 문상호·정성욱을 만나 선관위 관련 임무 준비를 점검했다고 봤습니다.'],
      ['노상원의 법정 진술', '임무 준비를 확인하거나 물품 구입을 재촉한 사실을 부인했습니다.'],
    ], 'verdict', '16, 27, 888~899'],
    ['before', '2024.12.1', 'burger', '안산 롯데리아에서 다시 만남', '노상원이 김용현 장관 공관을 다녀온 뒤 12:18~12:58 같은 롯데리아에서 문상호·김봉규·정성욱을 다시 만난 것으로 판결문에 적혀 있습니다.', 'verdict', '19, 29'],
    ['before', '12.3 낮', 'burger', '계엄 당일 롯데리아 회동', [
      ['노상원의 발언 · 판결문 기록', '판결문은 14:49~16:03 노상원이 김용군에게 아래와 같이 말하며 제2수사단 조직도 등이 적힌 문서를 보여 줬다고 기록합니다. 구삼회·방정환도 합류했습니다.', '오늘이 계엄이다'],
    ], 'verdict', '32~33, 889'],
    ['night', '19:20', 'safehouse', '경찰 지휘부에 계엄 예고', [
      ['윤석열의 발언 · 1심 판단', '조지호 경찰청장과 김봉식 서울경찰청장에게 아래와 같이 말했다고 재판부는 판단했습니다.', '오늘 밤 22시에 비상계엄을 선포해야겠다'],
      ['김용현의 문서 전달 · 1심 판단', '재판부는 김용현 장관이 국회·민주당사 등의 출동 시각과 장소가 적힌 문서를 건넸다고 봤습니다.'],
    ], 'verdict', '38~39'],
    ['night', '22:16', 'office', '국무회의 구성원 11명 모임', [
      ['판결문 기록', '중소벤처기업부 장관이 도착해 국무회의 구성원 11명이 모였습니다. 윤 대통령은 계엄을 선포하겠다며 아래와 같이 말하고 22:18쯤 대접견실을 떠났습니다.', '국무회의 심의를 했고 발표를 해야 하니 나는 간다'],
      ['1심 재판부 판단', '실질적인 국무회의 심의가 있었다고 보기 어렵고, 선포 전 심의 절차도 지켜졌다고 보기 어렵다고 판단했습니다.'],
      ['윤석열 측 주장', '11명이 모이기 전후로 계엄 선포를 논의했으니 실질적인 심의가 있었다고 주장했습니다.'],
    ], 'verdict', '43'],
    ['night', '22:27', 'office', '대국민담화와 비상계엄 선포', '윤 대통령이 대통령실 브리핑룸에서 22:23부터 대국민담화를 발표하고, 22:27 비상계엄을 선포했습니다.', 'verdict', '45'],
    ['night', '22:28', 'jcs', '합참 회의와 국회 출동 지시', [
      ['김용현의 지시 · 판결문 기록', '김 장관은 22:28쯤 합참 전투통제실로 이동해 22:32쯤 전군주요지휘관회의를 열었습니다. 22:33쯤 이진우 수방사령관에게 별도로 전화해 국회 출동과 도착 보고를 지시했습니다.'],
      ['1심 재판부 판단', '그 임무가 국회를 봉쇄해 계엄 해제 요구안 의결을 막는 것이었다고 판단했습니다.'],
    ], 'verdict', '48, 63, 782, 787'],
    ['night', '22:30', 'nec', '정보사 대원들의 선관위 진입', '판결문은 정보사 대원 10명이 과천 중앙선관위 청사 당직실에 들어가 휴대전화를 빼앗고 유선전화 선을 뽑은 뒤, 서버실을 사진으로 찍고 폐쇄했다고 기록합니다.', 'verdict', '89~90'],
    ['night', '22:48', 'assembly', '국회 출입 차단 시작', '경찰 기동대와 국회경비대가 국회 출입문을 막기 시작했습니다. 23:07쯤 국회의원 출입을 잠시 허용했습니다.', 'verdict', '54~55, 59~60'],
    ['night', '23:23', 'jcs', '계엄사령부 포고령 제1호 공고', '박안수 계엄사령관이 김용현 장관에게서 받은 ‘계엄사령부 포고령(제1호)’을 공고했습니다.', 'verdict', '48'],
    ['night', '23:33', 'assembly', '국회 상황 확인과 후속 통화', [
      ['1심 재판부 판단', '윤 대통령이 23:33쯤 이진우 사령관에게 국회 주변 상황을 물었고, 이후 00:32~00:36쯤 통화에서 본회의장에 있는 국회의원을 끌어내라는 취지로 지시했다고 판단했습니다.'],
      ['윤석열 측 주장', '의원들을 끌어내라는 지시를 한 사실이 없다고 주장했습니다.'],
    ], 'verdict', '67, 788~793'],
    ['night', '23:37', 'assembly', '국회의원까지 출입 통제 지시', '판결문에는 계엄 포고령을 근거로 국회의원을 포함한 모든 사람의 국회 출입을 통제하라는 지시가 내려졌다고 적혀 있습니다.', 'verdict', '57~58'],
    ['night', '23:49', 'assembly', '국회에 헬기 12대 착륙', '판결문은 707특임단 등 96명을 태운 헬기 12대가 00:11쯤까지 국회의사당 뒤 운동장에 차례로 내렸다고 기록합니다.', 'verdict', '72'],
    ['night', '00:24', 'assembly', '수방사 선발대 국회 진입', '판결문은 수방사 35특임대대 선발대가 국회 7문 옆 담을 넘어 들어갈 때 경찰이 도왔다고 기록합니다.', 'verdict', '64'],
    ['night', '00:32', 'assembly', '707특임단 국회 본관 진입', '판결문은 00:32~00:34쯤 김현태 707특임단장 등 19명이 국회의사당 233호 유리창을 깨고 본관 2층으로 들어갔다고 기록합니다.', 'verdict', '75'],
    ['night', '00:33', 'dsc', '정치인 3명 우선 체포 지시', '1심 재판부는 김용현 장관이 여인형 방첩사령관에게 이재명·우원식·한동훈을 우선 체포하라고 지시했다고 봤습니다. 판결문에는 00:38쯤 방첩사 출동조에 체포한 뒤 수방사 구금시설로 이동하라는 지시가 전달됐다고 적혀 있습니다.', 'verdict', '87~88'],
    ['night', '00:40', 'nec', '선관위에 3공수여단 도착', '판결문은 3공수여단 병력 138명이 01:08쯤까지 선관위 과천청사에 도착했고, 이 중 52명이 1층 로비를 점거했다고 기록합니다.', 'verdict', '96'],
    ['night', '01:03', 'assembly', '계엄 해제 요구안 가결', [
      ['판결문 기록', '00:49쯤 본회의가 열려 01:01쯤 해제 요구안이 상정됐고, 01:03쯤 재석 의원 190명 전원의 찬성으로 가결됐습니다.'],
      ['국회 회의록', '찬성표는 더불어민주당 153명, 국민의힘 18명, 조국혁신당 12명, 진보당 2명, 개혁신당·기본소득당·사회민주당 각 1명, 무소속 2명(우원식 국회의장 포함)입니다.'],
    ], 'verdict', '101, 643'],
    ['night', '01:06', 'assembly', '가결 뒤 이진우 사령관과 통화', [
      ['1심 재판부 판단', '해제 요구안 가결 뒤 윤 대통령이 이진우 수도방위사령관에게 전화해 아래와 같은 취지로 지시했다고 판단했습니다.', '총을 쏴서라도 문을 부수고 들어가서 끌어내라'],
      ['윤석열 측 주장', '이 통화에서 이런 지시를 한 사실이 없다고 주장했습니다.'],
      ['이진우의 법정 진술', '‘총’이라는 말은 기억했지만 이 문구 전체는 기억나지 않는다고 진술했습니다.'],
    ], 'verdict', '788, 794~796'],
    ['night', '01:13', 'assembly', '가결 뒤 두 번째 통화', [
      ['1심 재판부 판단', '윤 대통령이 이진우 수도방위사령관에게 아래와 같은 취지로 지시했다고 판단했습니다. 함께 차에 있던 부관과 운전 부사관의 진술을 근거로 들었습니다.', '결의안이 통과되었다고 하더라도 내가 두 번, 세 번 계엄하면 되니까 너네는 계속해라'],
      ['윤석열 측 주장', '01:06·01:13 통화에서 이런 지시를 한 사실이 없다고 주장했습니다.'],
      ['이진우의 법정 진술', '01:13 통화 내용은 기억나지 않는다고 진술했습니다.'],
    ], 'verdict', '67, 788, 796~799'],
    ['night', '01:16', 'jcs', '합참에서 계엄 관련 논의', '판결문은 윤 대통령이 합참 지하 결심지원실에서 김용현 장관·박안수 계엄사령관 등과 01:47쯤까지 논의했다고 기록합니다.', 'verdict', '101'],
    ['night', '01:45', 'assembly', '국회 출입 차단 해제', '경찰은 국회 출입 차단을 풀고 일부 기동대를 철수시키기 시작했습니다. 판결문에는 이날 국회 출입 통제에 경찰 기동대 29개, 약 2,036명이 동원됐다고 적혀 있습니다.', 'verdict', '59~60'],
    ['night', '04:26', 'office', '비상계엄 해제 발표', '윤 대통령이 계엄 해제 방침을 발표했습니다. 04:27~04:29 국무회의에서 참석자 13명 전원 합의로 해제안이 의결됐고, 04:32 국방부는 모든 병력이 복귀했다고 발표했습니다.', 'verdict', '101~102'],
  ].map(([phase, time, place, title, body, src, pages], i) => ({i, phase, time, place, title, body, src, pages}));
  const START = EVENTS.findIndex(e => e.time === '22:27');

  // 판결문으로 읽기: 장면마다 1심 판결문(서울중앙지법 2025고합129 등) 원문을 그대로 옮김. '…'은 줄인 부분.
  //  crime = 재판부가 인정한 범죄사실 · finding = 재판부의 사실 판단(판단 이유 부분)
  const J = (kind, text, terms = [], notes = []) => ({ kind, text, terms, notes });
  const JUDG = [
    J('crime', '피고인 윤석열은 제22대 국회의원선거를 앞둔 2024. 3. 말경 내지 4. 초경 서울 종로구 삼청동에 있는 대통령 안가에서 신원식(당시 국방부장관), 국가정보원장 조태용, 여인형 및 피고인 김용현(당시 경호처장)과 함께 식사하였는데, 그 자리에서 시국상황이 걱정된다고 하면서 ‘비상대권을 통해 헤쳐 나가는 것밖에는 방법이 없다’는 취지로 말하는 등 비상대권 내지 비상조치의 필요성을 말하였다.', ['비상대권', '안가'], [
      ['1심 재판부 판단', '군이 나서야 한다거나 비상계엄이 필요하다고 말했다는 부분은 증거가 부족해 인정하기 어렵다고 판단했습니다.']
    ]),
    J('crime', '피고인 윤석열은 국군의 날 시가행진을 마친 후 2024. 10. 1. 20:00경 대통령 관저에서 피고인 김용현, 여인형, 곽종근, 이진우와 함께 피고인 윤석열이 직접 준비한 음식들로 식사를 하면서, 언론‧방송계와 민주노총과 같은 노동계에 있는 좌익세력들에 관한 부정적인 발언과 함께 비상대권의 행사가 필요하다는 취지의 말을 하였다.', ['비상대권']),
    J('crime', '피고인 노상원은 2024. 11. 17. 점심경 국방부장관 공관에서 피고인 김용현을 만난 다음, 2024. 11. 17. 15:00경 … 롯데리아 안산상록수점에서 문상호와 정성욱에게 ‘부정선거와 관련된 놈들을 다 잡아서 족치면 부정선거가 사실로 확인될 것이다. 야구방망이, 케이블타이, 복면 등도 잘 준비해둬라’라고 지시하며 준비상황을 점검한 후 자리를 떠났고 …', ['정보사령부']),
    J('crime', '피고인 노상원은 2024. 12. 1. 오전경 국방부장관 공관에 방문하여 피고인 김용현을 만난 후 안산으로 이동하여, 2024. 12. 1. 12:18~12:58경 롯데리아 안산상록수점에서 만난 문상호와 김봉규, 정성욱에게 ‘조만간 계엄과 같은 상황이 발생할 수 있으니, 준비한 인원들(제2수사단에 배치할 정보사령부 요원) 대기 태세를 잘 유지해라. … 사령관(문상호)은 계엄이 선포되면 즉시 중앙선거관리위원회로 선발대를 보내서 서버실 등을 확보해라. 믿을 만한 인원들로 10명 정도 준비해라’라고 지시하며 중앙선거관리위원회 점거 등 관련 계획의 이행상황을 점검한 후 자리를 떠났다.', ['제2수사단', '정보사령부']),
    J('crime', '피고인 노상원은 2024. 12. 3. 14:49~16:03경 롯데리아 안산상록수점에서 피고인 김용군을 만나 ‘오늘이 계엄이다’라고 알려준 후, 제2수사단 조직도 등이 기재된 문서를 피고인 김용군에게 보여주었다.', ['제2수사단'], [
      ['판결문 기록', '구삼회·방정환도 회동에 합류했습니다.']
    ]),
    J('crime', '피고인 윤석열은 … 2024. 12. 3. 18:18~18:21경 대통령경호처장 박종준을 통해 피고인 조지호와 피고인 김봉식을 서울시 종로구 삼청동에 있는 대통령 안가로 불러, 2024. 12. 3. 19:20경 피고인 김용현과 함께 만났다. 그 자리에서 피고인 윤석열은 … ‘그렇기 때문에 내가 오늘 밤 22시에 비상계엄을 선포해야겠다.’, ‘국회를 포함해서 몇 곳에 계엄군이 출동할 것이다.’ … 피고인 김용현은 ‘2200 국회’, ‘2300 민주당사’, ‘비상계엄’, ‘여론조사꽃’ 등 계엄군이 출동할 시각과 장소 등 비상계엄 계획이 기재된 문서(A4용지) 1장씩을 피고인 조지호와 피고인 김봉식에게 각각 건네주었다.', ['안가', '비상계엄']),
    J('crime', '2024. 12. 3. 22:16경 중소벤처기업부장관 오영주가 도착함으로써 국무회의 구성원 11명이 모이게 되었다. 그러자 피고인 윤석열은 2024. 12. 3. 22:16~22:18경 대통령 집무실과 연결된 대접견실에서 국무위원 … 배석자들을 향해 ‘… 지금 계엄을 선포할 수밖에 없다. 국무회의 심의를 했고 발표를 해야 하니 나는 간다.’고 말하면서 피고인 김용현과 함께 대접견실에서 나온 후 …', ['국무회의 심의'], [
      ['1심 재판부 판단', '실질적인 국무회의 심의가 있었다고 보기 어렵고, 선포 전 심의 절차도 지켜졌다고 보기 어렵다고 판단했습니다.']
    ]),
    J('crime', '피고인 윤석열은 2024. 12. 3. 22:23~22:27경 대통령실 브리핑룸에서 피고인 김용현이 준비한 … 대국민담화를 발표하였고, 2024. 12. 3. 22:27경 비상계엄을 선포하였다.', ['비상계엄', '국무회의 심의']),
    J('crime', '피고인 김용현은 피고인 윤석열의 비상계엄 선포 직후인 2024. 12. 3. 22:28경 합동참모본부 지하에 있는 전투통제실로 이동한 후 박안수, 곽종근, 여인형, 이진우 등이 참여하는 전군주요지휘관회의를 개최‧주재하면서 먼저 ‘대통령님의 뜻을 받들어 임무명령을 하달한다. 이 시간 이후의 모든 군사활동은 장관이 책임진다. …’라고 강조한 다음 … ‘육군참모총장 박안수를 계엄사령관으로, 합동참모본부 차장 정진팔을 계엄사령부 부사령관으로 각각 임명한다. …’고 명령하였다.', ['합참', '계엄사령관', '수도방위사령부'], [
      ['판결문 기록', '김용현 장관은 22:32쯤 회의를 열었고, 22:33쯤 이진우 수방사령관에게 별도로 전화해 국회 출동과 도착 보고를 지시했습니다.'],
      ['1심 재판부 판단', '재판부는 그 임무의 목적이 국회를 봉쇄해 계엄 해제 요구안 의결을 막는 데 있었다고 판단했습니다.']
    ]),
    J('crime', '고동희 등 대원 10명은 문상호의 명령에 따라 2024. 12. 3. 22:30경 중앙선거관리위원회 과천청사 당직실로 진입하여 당직자 신○섭의 휴대전화를 빼앗아 사용하지 못하게 하였고, 유선전화의 전원선을 뽑아 유선전화도 사용하지 못하게 하였으며 … 선거정보센터 내 서버실의 A구역 통합명부시스템, D구역 통로, 통합스토리지 등을 사진으로 촬영한 후 서버실을 폐쇄하였으며 …', ['정보사령부']),
    J('crime', '… 피고인 조지호와 피고인 김봉식은 국회를 진공상태로 만들어 국회의원을 포함한 모든 사람의 국회 출입을 전면 차단하기로 결정하였다. 그에 따라 피고인 김봉식은 2024. 12. 3. 22:46경 … ‘국회로 들어가는 사람을 전면 차단하라’고 지시하였고 …', ['계엄 해제 요구'], [
      ['판결문 기록', '23:07쯤 국회의원 출입이 잠시 허용됐습니다.']
    ]),
    J('crime', '한편, 박안수는 2024. 12. 3. 23:23경 피고인 김용현으로부터 건네받은 계엄사령부 포고령(제1호)을 공고하였는데 … 그러나, ‘국회와 지방의회, 정당의 활동과 정치적 결사, 집회, 시위 등 일체의 정치활동을 금지’하는 위 포고령 제1항은 헌법상 입법권을 가지는 국회의 기능을 완전히 정지시켜 사실상 폐지하는 것과 같고, 이는 대한민국의 통치구조와 체제를 파괴 또는 변혁시키려는 것이며 …', ['포고령', '국헌문란']),
    J('crime', '피고인 윤석열은 군과 경찰의 국회 봉쇄에도 불구하고 국회의원들이 담을 넘는 등으로 국회 본회의장에 집결하고 있던 2024. 12. 3. 23:33경~2024. 12. 4. 00:36경 총 4회에 걸쳐 직접 현장을 지휘하고 있던 이진우에게 전화하여 상황이 어떠냐고 물어 … 이진우에게 ‘아직도 못 들어갔어? 본회의장으로 가서 4명이 1명씩 들쳐 업고 나오라고 해’라고 지시하였으며 …', ['수도방위사령부', '계엄 해제 요구'], [
      ['1심 재판부 판단', '재판부는 이 지시가 00:32~00:36쯤 통화에서 나왔다고 봤습니다.']
    ]),
    J('crime', '또한 피고인 조지호는 2024. 12. 3. 23:36경 피고인 김봉식에게 전화하여 ‘포고령에 따라서 국회를 전면 통제하라’고 지시하였고 … 2024. 12. 3. 23:37경 … 국회 출입문에 배치된 각 기동대 및 국회경비대 지휘관 등에게 ‘각 출입문 현 시간부터 재차 통제, 전원 통제입니다. 아무도 들어갈 수 없습니다. 국회의원 포함해서 전부 통제’라며 국회 출입을 전면 금지하도록 지시하였다.', ['포고령', '불체포특권']),
    J('crime', '… 2024. 12. 3. 23:49경부터 2024. 12. 4. 00:11경까지 제707특임단장 김현태를 포함하여 … 합계 96명이 탑승하고 있는 헬기 12대를 국회의사당 후면 운동장에 3대씩 순차로 착륙시켜 제707특임단 병력을 국회 경내로 진입시켰고 …', ['707특임단', '특수전사령부']),
    J('crime', '… 이진우로부터 ‘인적이 드문 곳으로 돌아서 경찰 협조를 받아 담을 넘어 들어가라’는 지시를 받고, 그곳에 있던 경찰의 도움을 받아 2024. 12. 4. 00:24경 국회 7문 옆에 있는 담을 넘어 국회 경내로 진입하였다.', ['수도방위사령부'], [
      ['판결문 기록', '이 지시를 받은 선발대는 수도방위사령부 35특임대대 소속이었습니다.']
    ]),
    J('crime', '… 제707특임단장 김현태는 2024. 12. 4. 00:32~00:34경 약 18명의 병력과 함께 국회의사당 우측면으로 이동하여 미리 준비한 망치(전체길이 약 40cm) 및 소총의 총구 부분으로 유리창 2개를 깨뜨리고 국회의사당 내부로 침투하였고 … 국회 당직자 등이 소화기를 분사하고 소파 등 집기류로 복도를 막아 진입이 어렵게 되자 …', ['707특임단'], [
      ['판결문 기록', '진입 지점은 국회의사당 본관 2층 233호 유리창이었습니다.']
    ]),
    J('crime', '한편, 피고인 김용현은 국회의 비상계엄 해제요구안 가결이 임박하자 이를 저지하기 위해, 2024. 12. 4. 00:33경 여인형에게 ‘이재명, 우원식, 한동훈 등 3명을 우선 체포하라’고 지시하였고, 여인형은 그 명령을 방첩사령부 방첩수사단장 김대우에게 전달하였으며, 김대우는 2024. 12. 4. 00:38경 … ‘기존 부여된 구금인원 전면 취소한다. 모든 팀은 이재명, 우원식, 한동훈을 체포하여 구금시설(수방사)로 이동한다.’는 명령을 내렸다.', ['방첩사령부', '불체포특권']),
    J('crime', '… 2024. 12. 4. 00:40~01:08경 … 선거관리위원회 과천청사에 도착한 육군특수전사령부 제3공수특전여단 병력 138명 함께 2024. 12. 4. 01:30경까지 선거관리위원회 과천청사 외곽 및 1층 로비를 점거하였다.', ['특수전사령부'], [
      ['판결문 기록', '이 가운데 52명이 1층 로비를 점거했습니다.']
    ]),
    J('crime', '2024. 12. 4. 00:49경 비상계엄 해제 의결을 위한 국회 본회의가 개최되었고, 2024. 12. 4. 01:01경 비상계엄 해제요구안이 국회에 상정되었으며, 2024. 12. 4. 01:03경 재석 국회의원 190명 … 만장일치로 비상계엄 해제요구 결의안이 가결되었다.', ['계엄 해제 요구']),
    J('finding', '피고인 윤석열은 01:06경 통화에서 이진우에게 ‘아직도 못 갔냐?, 뭐하고 있냐?’라는 취지로 말하였고, 이에 이진우는 ‘지금 본회의장 앞까지 갔는데 사람이 너무 많아서 문에 접근을 못 합니다. 문을 부수기가 불가능한 상황입니다.’라는 취지로 말하였다. 이에 피고인 윤석열은 ‘총을 쏴서라도 문을 부수고 들어가서 끌어내라’라는 취지로 이야기한 후 ‘어? 어?’라며 확인하였는데, 이에 이진우는 \'예\'라고 대답하였다.', ['계엄 해제 요구']),
    J('crime', '계속해서 피고인 윤석열은 비상계엄 해제요구안이 가결된 이후인 2024. 12. 4. 01:13경 이진우에게 전화하여 ‘국회의원이 190명 들어왔다는데 실제로 190명이 들어왔다는 것은 확인도 안 되는 거고’, ‘그러니까 내가 계엄 선포되기 전에 병력을 움직여야 한다고 했는데 다들 반대해서’, ‘해제됐다 하더라도 내가 두 번, 세 번 계엄령 선포하면 되는 거니까 계속 진행해’라고 지시하였다.', ['계엄 해제 요구'], [
      ['1심 재판부 판단', '재판부는 이진우와 함께 차에 있던 부관과 운전 부사관의 진술을 근거로 들었습니다.']
    ]),
    J('crime', '그러나 피고인 윤석열은 즉각 비상계엄을 해제하지 아니하고 2024. 12. 4. 01:16~01:47경 합동참모본부 지하에 위치한 결심지원실에서 국방부장관인 피고인 김용현, 계엄사령관 박안수, 국가안보실 2차장 인성환, 국방비서관 최병옥 등과 관련 논의를 계속하였다.', ['계엄 해제 요구', '합참']),
    J('crime', '결국 피고인 조지호와 피고인 김봉식은 경찰 기동대 및 국회경비대가 1차로 국회를 봉쇄하기 시작한 2024. 12. 3. 22:48경부터 국회의원 등의 출입 차단을 완전히 해제하고 일부 기동대가 국회에서 철수하기 시작한 2024. 12. 4. 01:45경까지 사이에, …', ['포고령'], [
      ['판결문 기록', '이날 국회 출입 통제에 경찰 기동대 29개, 약 2,036명이 동원됐습니다.']
    ]),
    J('crime', '이후 피고인 윤석열은 2024. 12. 4. 04:26경 비상계엄 해제를 발표하였고 국무총리 한덕수의 주재로 2024. 12. 4. 04:27~04:29경 국무회의가 개최되어 참석자 13명 전원 합의로 비상계엄 해제안이 의결되었고, 국방부는 2024. 12. 4. 04:32경 국회, 중앙선거관리위원회 등에 출동하였던 모든 병력들이 원소속 부대에 복귀하였음을 발표하였다.', ['국무회의 심의']),
  ];
  // 참고 용어 (법조문은 헌법·형법 원문 기준)
  const TERMS = {
    '비상계엄': '전시·사변 등 국가비상사태에 병력으로 군사상 필요에 응하거나 공공의 안녕질서를 유지해야 할 때 대통령이 선포합니다. 선포하면 지체 없이 국회에 알려야 합니다(헌법 제77조).',
    '계엄 해제 요구': '국회 재적의원 과반수가 요구하면 대통령은 계엄을 해제해야 합니다(헌법 제77조 제5항).',
    '국무회의 심의': '계엄 선포·해제는 국무회의 심의를 거쳐야 합니다(헌법 제89조).',
    '포고령': '계엄사령관이 계엄 지역에 내리는 명령. 제1호 포고령은 국회·정당 활동을 포함한 일체의 정치활동을 금지했습니다.',
    '국헌문란': '내란죄의 요건인 ‘국헌을 문란할 목적’. 헌법기관을 강압으로 전복하거나 그 권능 행사를 불가능하게 하는 것 등입니다(형법 제91조).',
    '불체포특권': '국회의원은 현행범이 아니면 회기 중 국회 동의 없이 체포·구금되지 않습니다(헌법 제44조).',
    '비상대권': '헌법 용어는 아니며, 비상시 대통령의 예외적 권한(비상계엄 등)을 두루 이르는 말입니다.',
    '안가': '대통령 안전가옥. 서울 종로구 삼청동의 대통령 전용 시설입니다.',
    '제2수사단': '계엄 뒤 부정선거 의혹 등을 수사하려고 계엄사령부 합동수사본부 아래 두기로 한 조직(판결문)입니다.',
    '정보사령부': '국군정보사령부. 군의 정보·첩보 업무를 맡는 부대로, 그날 밤 중앙선관위에 먼저 들어갔습니다.',
    '방첩사령부': '국군방첩사령부. 군 방첩·보안 업무를 맡는 부대입니다.',
    '수도방위사령부': '서울 방어를 맡는 육군 부대(수방사). 그날 밤 국회로 병력을 보냈습니다.',
    '707특임단': '육군특수전사령부 소속 제707특수임무단. 헬기를 타고 국회 운동장에 내렸습니다.',
    '특수전사령부': '육군특수전사령부(특전사). 공수특전여단과 707특임단 등을 거느린 부대입니다.',
    '합참': '합동참모본부. 각 군의 작전을 지휘하는 기관으로, 지하 전투통제실·결심지원실에서 계엄 관련 회의가 열렸습니다.',
    '계엄사령관': '계엄이 선포된 지역에서 행정·사법 사무 등을 관장하는 군 지휘관입니다. 그날 밤 박안수 육군참모총장이 임명됐습니다.',
  };
  // 서울 도심 개략도: 경도 126.895~127.025, 위도 37.512~37.598
  const W = 1000, H = 760, LNG = [126.895, 127.025], LAT = [37.598, 37.512];
  const X = lng => (lng - LNG[0]) / (LNG[1] - LNG[0]) * W;
  const Y = lat => (lat - LAT[0]) / (LAT[1] - LAT[0]) * (H - 190);
  const HAN = [[126.895, 37.556], [126.906, 37.549], [126.918, 37.542], [126.932, 37.535], [126.946, 37.527], [126.960, 37.520], [126.974, 37.5155], [126.989, 37.5135], [127.002, 37.5165], [127.012, 37.5235], [127.025, 37.5285]];
  const INSETS = {ansan: {x: 250, y: 590, w: 180, h: 140, label: '안산 · 약 30km'}, gwacheon: {x: 470, y: 590, w: 250, h: 140, label: '과천 · 남쪽 약 12km'}};
  const CONTENT = {x: 110, y: 40, w: 870, h: 700}; // 장소·이름표가 차지하는 범위 (빈자리 없이 맞출 기준)
  function pos(p) {
    if (!p.inset) return [X(p.x), Y(p.y)];
    const b = INSETS[p.inset]; return [b.x + p.x * b.w, b.y + p.y * b.h];
  }
  const PHASE = { before: '그 전', night: '12월 3일 밤 → 4일 새벽' };
  const PHASE_W = { before: 24, night: 76 }; // 시간 막대에서 차지하는 너비(%)
  const pane = $('#nightPane');
  let built = false, idx = START, timer = null, focusPlace = null, showAllCases = false;

  // 같은 재판 인원(본인 포함)
  const trialSize = (p, r) => {
    const ids = new Set([p.id, ...(r.members || [])]);
    if (r.family) persons.forEach(v => { if (v.records.some(x => x.family === r.family)) ids.add(v.id); });
    return ids.size;
  };
  // 시간 막대 위 점 위치(%)
  const evX = e => {
    const list = EVENTS.filter(v => v.phase === e.phase), k = list.indexOf(e);
    const start = e.phase === 'before' ? 0 : PHASE_W.before;
    return start + PHASE_W[e.phase] * (k + .5) / list.length;
  };

  // 시간 막대 눈금 (사내판): 밤 장면에서 시(hour)가 바뀌는 첫 장면 자리에 '23시' 같은 글자
  function hourTicks() {
    const out = []; let prev = null;
    EVENTS.filter(e => e.phase === 'night' && /^\d\d:\d\d$/.test(e.time)).forEach(e => {
      const h = +e.time.slice(0, 2);
      if (h !== prev) out.push([evX(e), h]);
      prev = h;
    });
    return out;
  }

  function build() {
    pane.innerHTML = `
      <div class="nm">
        <figure class="nm-map" id="nmMap">
          <svg id="nmSvg" viewBox="${CONTENT.x} ${CONTENT.y} ${CONTENT.w} ${CONTENT.h}" role="img" aria-label="12월 3일 밤 사건이 벌어진 장소를 표시한 서울 개략도">
            <defs><radialGradient id="nmGlow"><stop offset="0" stop-color="#e5484d" stop-opacity=".6"/><stop offset="1" stop-color="#e5484d" stop-opacity="0"/></radialGradient></defs>
            <path class="nm-river" d="M${HAN.map(([a, b]) => `${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join(' L')}"/>
            <text class="nm-area river" x="${X(126.951)}" y="${Y(37.5205) + 34}">한강</text>
            <text class="nm-area" x="${X(126.918)}" y="${Y(37.5255) + 26}">여의도</text>
            <text class="nm-area" x="${X(126.975)}" y="${Y(37.5395) - 34}">용산</text>
            <text class="nm-area" x="${X(126.978)}" y="${Y(37.574)}">종로</text>
            ${Object.values(INSETS).map(b => `<g class="nm-inset"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10"/><text x="${b.x + 12}" y="${b.y + 22}">${esc(b.label)}</text></g>`).join('')}
            <g id="nmTrail"></g>
            ${PLACES.map(p => { const [x, y] = pos(p); const [lx, ly, la] = LABEL[p.id] || [16, -14, 'start']; return `
            <g class="nm-pin" data-place="${p.id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(p.name)} · ${esc(p.sub)}">
              <circle class="glow" r="70" fill="url(#nmGlow)"/><circle class="ring" r="15"/><circle class="dot" r="6"/>
              <text class="name" x="${lx}" y="${ly}" text-anchor="${la}">${esc(p.name)}</text>
              <text class="sub" x="${lx}" y="${ly + 20}" text-anchor="${la}">${esc(p.sub)}</text></g>`; }).join('')}
          </svg>
        </figure>
        <section class="nm-scene">
          <div aria-live="polite">
            <p class="nm-date"><span id="nmDate"></span><span class="nm-step" id="nmStep"></span></p>
            <p class="nm-clock" id="nmClock"></p>
            <h3 class="nm-place-name" id="nmPlace"></h3>
            <h4 class="nm-headline" id="nmHeadline"></h4>
          </div>
          <p class="nm-src" id="nmSrc"></p>
          <div class="nm-text" id="nmText"></div>
          <div class="nm-controls">
            <button class="nm-ctl" id="nmPrev" aria-label="이전 장면">‹</button>
            <button class="nm-play" id="nmPlay" aria-pressed="false"><span aria-hidden="true">▶</span> 그날 밤 따라가기</button>
            <button class="nm-ctl" id="nmNext" aria-label="다음 장면">›</button>
          </div>
          <div class="nm-cases" id="nmCases"></div>
        </section>
        <aside class="nm-read" id="nmRead" aria-label="판결문으로 읽기"></aside>
        <div class="nm-track" role="group" aria-label="시간 순서">
          <div class="nm-track__rail">
            ${Object.keys(PHASE).map(ph => `<span class="nm-track__seg nm-track__seg--${ph}" style="width:${PHASE_W[ph]}%"><i>${PHASE[ph]}</i></span>`).join('')}
            <span class="nm-track__fill" id="nmFill"></span>
            ${EVENTS.map(e => `<button class="nm-track__dot${evX(e) < 8 ? ' is-start' : evX(e) > 92 ? ' is-end' : ''}" data-ev="${e.i}" style="left:${evX(e).toFixed(2)}%" aria-label="${esc(e.time)} · ${esc(P[e.place].name)}"><span>${esc(e.time)}<em> · ${esc(P[e.place].name)}</em></span></button>`).join('')}
            ${hourTicks().map(([x, h], k, all) => `<i class="nm-track__tick${all[k + 1] && all[k + 1][0] - x < 7 ? ' is-tight' : ''}${x > 95 ? ' is-end' : ''}" style="left:${x.toFixed(2)}%" aria-hidden="true">${h}시</i>`).join('')}
          </div>
        </div>
      </div>`;
    built = true;
    fit();
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe($('#nmMap'));
    show(START);
  }

  // 지도가 영역을 가득 채우게: 영역 비율에 맞춰 보이는 범위를 넓히고,
  // 넓은 화면에서는 왼쪽(장면 설명이 겹치는 자리)을 비워 장소들이 오른쪽에 크게 놓이게 함
  function fit() {
    const box = $('#nmMap'), svg = $('#nmSvg'); if (!box || !svg) return;
    const pw = box.clientWidth, ph = box.clientHeight; if (!pw || !ph) return;
    const scene = $('.nm-scene', pane), read = $('.nm-read', pane), overlay = getComputedStyle(scene).position === 'absolute';
    const ow = overlay ? scene.offsetWidth + 24 : 0, rw = overlay && read ? read.offsetWidth + 24 : 0;
    const s = Math.min((pw - ow - rw) / CONTENT.w, ph / CONTENT.h);
    const vw = pw / s, vh = ph / s;
    const x0 = CONTENT.x - ow / s - ((pw - ow - rw) / s - CONTENT.w) / 2, y0 = CONTENT.y - (vh - CONTENT.h) / 2;
    svg.setAttribute('viewBox', `${x0.toFixed(1)} ${y0.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
  }

  function caseChips(place) {
    const chips = place.cases.map(([pid, cid]) => {
      const p = persons.find(v => v.id === pid), r = p && p.records.find(x => x.id === cid);
      if (!r) return '';
      const n = trialSize(p, r);
      return `<button class="nm-case" data-id="${esc(pid)}" data-case-link="${esc(cid)}">${avatar(p, 'ava--sm')}<b>${esc(r.label)}</b><small>${esc(p.name)}${n > 1 ? ` 외 ${n - 1}` : ''}</small></button>`;
    }).filter(Boolean);
    const MAX = isMobile() ? 3 : 6; // 사내판: 넓은 화면은 6개까지 바로
    const shown = showAllCases ? chips : chips.slice(0, MAX);
    return `<p class="nm-cases__title">여기서 이어지는 재판 기록 ${chips.length}개</p><div class="nm-cases__list">${shown.join('')}</div>
      ${chips.length > MAX ? `<button class="nm-more" data-more>${showAllCases ? '접기' : `${chips.length - MAX}개 더 보기`}</button>` : ''}`;
  }

  function eventBody({body}) {
    if (typeof body === 'string') return `<p>${esc(body)}</p>`;
    return `<dl class="nm-accounts">${body.map(([label, explanation, quote]) => `
      <div><dt>${esc(label)}</dt><dd>${esc(explanation)}${quote ? `<q>${esc(quote)}</q>` : ''}</dd></div>`).join('')}</dl>`;
  }

  // 판결문 문장 읽기 쉽게: 따옴표 안 말과 시각을 도드라지게
  const readable = t => esc(t).replace(/‘([^’]+)’/g, '<mark>‘$1’</mark>').replace(/(\d{1,2}:\d{2}(?:~\d{1,2}:\d{2})?경)/g, '<b class="nm-read__t">$1</b>');
  const ACCOUNT = label => /재판부|판결문|판단/.test(label) ? 'court' : /공소|특검/.test(label) ? 'claim' : 'party';
  // 심급별 한 줄: 1심 '윤석열 무기징역 · 2026.02.19' / 예정은 '2027.01.26 선고 예정'(강조)
  function stageRows(st) {
    return st.map((s, k) => {
      const result = String(s[0] || ''), date = String(s[2] || '').replace(/\s*예정.*/, '');
      if (!result || /미확인|미진행|미도달|판단 전/.test(result)) return '';
      const due = /예정/.test(result + (s[2] || ''));
      const text = due ? `${date} ${result}` : `윤석열 ${result}${date ? ` · ${date}` : ''}`;
      return `<div${due ? ' class="is-due"' : ''}><dt>${stageName(k + 1)}</dt><dd>${esc(text)}</dd></div>`;
    }).join('');
  }
  function readPanel(e) {
    const j = JUDG[e.i], body = typeof e.body === 'string' ? [['판결문 기록', e.body]] : e.body;
    // 판결문 인용 곁에는 인용문에 없는 사실과 별도 자료·진술만 표시합니다.
    const notes = j ? [...j.notes, ...body.filter(([label]) => ACCOUNT(label) !== 'court')] : body;
    const p = persons.find(v => v.id === 'yoon'), r = p && p.records.find(x => x.id === 'yoon-main'), st = (r && r.stages) || [];
    return `
      <p class="nm-read__eyebrow">판결문으로 읽기</p>
      ${j ? `<section class="nm-read__sec">
        <h3>${j.kind === 'finding' ? '재판부의 사실 판단' : '인정된 범죄사실'} <small>1심 판결문</small></h3>
        <blockquote class="nm-read__quote">${readable(j.text)}</blockquote>
      </section>` : ''}
      ${notes.length ? `<section class="nm-read__sec">
        <ul class="nm-read__points">${notes.map(([label, text, quote]) => {
          const k = ACCOUNT(label);
          return `<li class="is-${k}"><span class="nm-read__tag">${esc(k === 'claim' ? '특검 주장' : label)}</span><p>${esc(text)}${quote ? `<q>${esc(quote)}</q>` : ''}</p></li>`;
        }).join('')}</ul>
      </section>` : ''}
      ${j && j.terms.length ? `<section class="nm-read__sec">
        <h3>참고 용어</h3>
        <dl class="nm-read__terms">${j.terms.filter(t => TERMS[t]).map(t => `<div><dt>${esc(t)}</dt><dd>${esc(TERMS[t])}</dd></div>`).join('')}</dl>
      </section>` : ''}
      ${st[0] ? `<section class="nm-read__sec nm-read__case">
        <h3>윤석열 등 내란 사건 <small>2025고합129 등</small></h3>
        <dl class="nm-read__stages">${stageRows(st)}</dl>
        <button type="button" class="nm-read__go" data-id="yoon" data-case-link="yoon-main">재판 기록 보기 <span aria-hidden="true">→</span></button>
      </section>` : ''}`;
  }

  function renderPlaceEvents(container, place, rebuild) {
    if (rebuild) container.innerHTML = `<ol class="nm-list">${EVENTS.filter(v => v.place === place).map(v => `
      <li>
        <button type="button" data-ev="${v.i}" aria-controls="nmEvent${v.i}">
          <span class="nm-list-time">${esc(v.time)}</span>
          <span><strong>${esc(v.title)}</strong><small class="nm-list-source">${esc(sourceText(v))}</small></span>
        </button>
        <div class="nm-list-detail" id="nmEvent${v.i}">${eventBody(v)}</div>
      </li>`).join('')}</ol>`;
    $$('.nm-list button', container).forEach(button => {
      const expanded = +button.dataset.ev === idx;
      button.setAttribute('aria-expanded', expanded);
      button.nextElementSibling.hidden = !expanded;
    });
  }

  function show(i, opts = {}) {
    if (EVENTS[i] && EVENTS[i].place !== EVENTS[idx]?.place) showAllCases = false;
    idx = Math.max(0, Math.min(EVENTS.length - 1, i));
    const e = EVENTS[idx], place = P[e.place];
    const previousPlace = focusPlace;
    focusPlace = opts.place || null;
    const clock = $('#nmClock');
    clock.textContent = e.time;
    clock.classList.toggle('is-text', !/^\d\d:\d\d$/.test(e.time));
    $('#nmPrev').disabled = idx === 0;
    $('#nmNext').disabled = idx === EVENTS.length - 1;
    $('#nmDate').textContent = e.phase === 'night' ? (/^0[0-5]|해제/.test(e.time) ? '2024년 12월 4일 수요일 새벽' : '2024년 12월 3일 화요일 밤') : '계엄 이전';
    $('#nmStep').textContent = `${idx + 1} / ${EVENTS.length}`;
    $('#nmPlace').textContent = place.name;
    const headline = $('#nmHeadline');
    headline.hidden = !!focusPlace;
    headline.textContent = e.title;
    const source = $('#nmSrc');
    source.hidden = !!focusPlace;
    source.textContent = sourceText(e);
    const text = $('#nmText');
    // 장면 설명은 오른쪽 '판결문으로 읽기'에 (왼쪽은 장소를 눌렀을 때 그곳의 장면 목록만)
    text.hidden = !focusPlace;
    if (focusPlace) renderPlaceEvents(text, focusPlace, focusPlace !== previousPlace);
    else text.innerHTML = '';
    $('#nmRead').innerHTML = readPanel(e);
    $('#nmRead').scrollTop = 0;
    $('#nmCases').innerHTML = caseChips(place);
    $$('.nm-pin', pane).forEach(g => {
      const id = g.dataset.place, seen = EVENTS.slice(0, idx + 1).some(v => v.place === id);
      g.classList.toggle('is-active', id === e.place); g.classList.toggle('is-seen', seen && id !== e.place);
      g.querySelector('.sub').textContent = id === e.place ? e.title : P[id].sub;
    });
    $$('.nm-track__dot', pane).forEach(b => { const n = +b.dataset.ev; b.classList.toggle('is-active', n === idx); b.classList.toggle('is-past', n < idx); b.setAttribute('aria-pressed', n === idx); });
    $('#nmFill').style.width = evX(e).toFixed(2) + '%';
    const night = EVENTS.filter(v => v.phase === 'night' && v.i <= idx).map(v => pos(P[v.place]));
    const pts = ps => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    $('#nmTrail').innerHTML = e.phase === 'night' && night.length > 1
      ? `${night.length > 2 ? `<polyline class="nm-trail nm-trail--past" points="${pts(night.slice(0, -1))}"/>` : ''}<polyline class="nm-trail" points="${pts(night.slice(-2))}"/>` : '';
  }

  function stop() {
    clearInterval(timer); timer = null;
    const b = $('#nmPlay'); if (!b) return;
    b.setAttribute('aria-pressed', 'false'); b.querySelector('span').textContent = '▶';
  }
  function play() {
    if (timer) return stop();
    if (idx >= EVENTS.length - 1) idx = -1;
    $('#nmPlay').setAttribute('aria-pressed', 'true'); $('#nmPlay').querySelector('span').textContent = '❚❚';
    const advance = () => {
      if (pane.hidden) return stop();
      show(idx + 1);
      if (idx === EVENTS.length - 1) stop();
    };
    timer = setInterval(advance, 3200);
    advance();
  }

  pane.addEventListener('click', ev => {
    const t = ev.target;
    if (t.closest('#nmPlay')) return play();
    if (t.closest('#nmPrev')) { stop(); return show(idx - 1); }
    if (t.closest('#nmNext')) { stop(); return show(idx + 1); }
    if (t.closest('[data-more]')) { showAllCases = !showAllCases; $('#nmCases').innerHTML = caseChips(P[EVENTS[idx].place]); return; }
    const b = t.closest('[data-ev]'); if (b) { stop(); return show(+b.dataset.ev, { place: b.closest('.nm-list') ? focusPlace : null }); }
    const g = t.closest('.nm-pin'); if (g) { stop(); return show(EVENTS.find(v => v.place === g.dataset.place).i, { place: g.dataset.place }); }
    if (t.closest('[data-case-link]')) stop(); // 재판 상세는 공용 처리(main.js)가 엶
  });
  pane.addEventListener('keydown', ev => {
    const g = ev.target.closest('.nm-pin');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });

  // 보기가 열릴 때 한 번만 그림 (다른 조건이 바뀌어도 그날 밤 내용은 같음)
  function render() { if (!pane.hidden && !built) build(); if (pane.hidden) stop(); else if (built) requestAnimationFrame(fit); }
  return { render, count: () => PLACES.length };
})();
