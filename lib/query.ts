/** Domain vocabulary maps concepts, never queries to page IDs or answers. */
// 패턴은 공백을 한 칸으로 줄인 질문에 적용한다. 띄어 쓸 수 있는 복합어에만 \s?를 두고,
// 짧은 어간(약·나이·재등록)은 다른 낱말의 일부일 때만 뺀다(예약·서약·취약·노약자, 하나이상, 현재등록).
// 경구약·처방약·투약·당뇨병약, 참여가능나이, 탈락자재등록 같은 복합어는 그대로 인정한다.
const notMedicine='(?<![예서취요계협노])';
export const conceptRules = [
 {pattern:/거주|직장|관할\s?지역/,terms:['거주자','직장인','관할지역','등록'],required:[['거주','직장','관할지역']]},
 {pattern:/참여\s?신청/,terms:['참여신청'],required:[['참여신청']]},
 {pattern:new RegExp(`혈압\\s?약|고혈압.*(?:${notMedicine}약|복용)`),terms:['고혈압','약물복용','등록'],required:[['고혈압','혈압'],['약물','복용']]},
 {pattern:new RegExp(`당뇨\\s?약|당뇨.*(?:${notMedicine}약|복용)`),terms:['당뇨','약물복용','등록'],required:[['당뇨'],['약물','복용']]},
 {pattern:/(?<!하)나이|몇\s?살|연령/,terms:['나이','연령','성인'],required:[['나이','연령','성인']]},
 {pattern:/우선.*(?:뽑|선발|모집)|모집.*우선/,terms:['우선순위','등록'],required:[['우선']]},
 {pattern:/(?<!현)(?:재등록|재참여)|다시\s?참여/,terms:['재등록','재참여','서비스종료'],required:[['재등록','재참여']]},
 {pattern:/건강\s?위험\s?요인.*없/,terms:['건강위험요인','등록','없거나'],required:[['건강위험요인'],['등록','선정']]},
 {pattern:/검진.*(?:개월|이내)|결과지.*(?:개월|인정|유효|기간)/,terms:['검진','개월','결과'],required:[['검진'],['개월']]},
 {pattern:/탈락.*(?:처리|관리자)|(?:관리자).*탈락/,terms:['탈락관리','중도탈락','처리'],required:[['탈락']]},
 {pattern:/식사\s?일기/,terms:['식사일기'],required:[['식사일기']]},
 {pattern:/활동량계.*(?:안\s?[될돼되]|오류)|(?:연결|연동).*(?:안\s?[될돼되]|오류)/,terms:['연동','오류','연결'],required:[['오류','장애','안되']]},
 {pattern:/회원\s?가입/,terms:['회원가입'],required:[['회원가입']]},
 {pattern:/내\s?한\s?끼/,terms:['내한끼'],required:[['내한끼']]},
 {pattern:/갤럭시\s?워치|애플\s?워치/,terms:['자체활동량계','삼성헬스','애플건강'],required:[['자체활동량계','삼성헬스','애플건강']]},
 {pattern:/인력|직군|인원\s?구성/,terms:['인력','전문인력','구성','채용'],required:[['인력','채용']]},
 {pattern:/관리자\s?(?:계정|등록|승인)|관리자.*계정|(?:담당자|직원).*계정/,terms:['관리자','계정','등록','승인'],required:[['관리자'],['계정','승인']]},
 {pattern:/인센티브|상품권|보상\s?물품|머그컵|기념품/,terms:['인센티브','물품','제공'],required:[['인센티브','물품','상품권']]},
];
const spaced=(query:string)=>query.replace(/\s+/g,' ');
export function queryConcepts(query:string){const q=spaced(query);const rules=conceptRules.filter(r=>r.pattern.test(q));return queryIntent(query).app ? rules.filter(r=>r!==conceptRules[0]) : rules;}
export function queryIntent(query:string){
 const q=spaced(query);
 return {registration:/등록|참가|신청|참여.*(?:가능|수\s?있)|모집|뽑/.test(q)&&!/회원\s?가입|일기|한\s?끼|수동|건강\s?정보|음식/.test(q),
 app:/앱|대시보드|회원\s?가입|참여\s?신청|일기|한\s?끼|자동\s?로그인|건강관리\s?달력|활동량계|식사\s?사진|식단|섭취량|방문.*예약/.test(q),
 admin:/관리자|처리|산출|실적/.test(q)};
}

export function outsideGuidelineScope(query:string){return /비트코인|암호화폐|주식.*(?:투자|수익|매매)|우주선.*(?:궤도|엔진)/.test(query);}

const taskPatterns=[/회원\s?가입/,/탈락.*(?:처리|관리)/,/식사\s?일기|내\s?한\s?끼/,/활동량계.*(?:연결|연동)/];
/** 질문에 들어 있는 업무. 둘 이상이면 서로 다른 업무를 함께 물은 것이고, 같은 패턴으로 쪽 본문도 확인한다. */
export function matchedTasks(query:string){const q=spaced(query);return taskPatterns.filter(p=>p.test(q));}
