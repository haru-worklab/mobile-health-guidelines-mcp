/** Domain vocabulary maps concepts, never queries to page IDs or answers. */
export const conceptRules = [
 {pattern:/거주|직장|관할지역/,terms:['거주자','직장인','관할지역','등록'],required:[['거주','직장','관할지역']]},
 {pattern:/참여신청/,terms:['참여신청'],required:[['참여신청']]},
 {pattern:/혈압약|고혈압.*(?:약|복용)/,terms:['고혈압','약물복용','등록'],required:[['고혈압','혈압'],['약물','복용']]},
 {pattern:/당뇨약|당뇨.*(?:약|복용)/,terms:['당뇨','약물복용','등록'],required:[['당뇨'],['약물','복용']]},
 {pattern:/나이|몇살|연령/,terms:['나이','연령','성인'],required:[['나이','연령','성인']]},
 {pattern:/우선.*(?:뽑|선발|모집)|모집.*우선/,terms:['우선순위','등록'],required:[['우선']]},
 {pattern:/재등록|재참여|다시참여/,terms:['재등록','재참여','서비스종료'],required:[['재등록','재참여']]},
 {pattern:/건강위험요인.*없/,terms:['건강위험요인','등록','없거나'],required:[['건강위험요인'],['등록','선정']]},
 {pattern:/검진.*(?:개월|이내|결과지)/,terms:['검진','개월','결과'],required:[['검진'],['개월']]},
 {pattern:/탈락.*(?:처리|관리자)|(?:관리자).*탈락/,terms:['탈락관리','중도탈락','처리'],required:[['탈락']]},
 {pattern:/식사일기/,terms:['식사일기'],required:[['식사일기']]},
 {pattern:/활동량계.*(?:안될|안돼|안되|오류)|(?:연결|연동).*(?:안될|안돼|안되|오류)/,terms:['연동','오류','연결'],required:[['오류','장애','안되']]},
 {pattern:/회원가입/,terms:['회원가입'],required:[['회원가입']]},
 {pattern:/내한끼/,terms:['내한끼'],required:[['내한끼']]},
 {pattern:/갤럭시워치|애플워치/,terms:['자체활동량계','삼성헬스','애플건강'],required:[['자체활동량계','삼성헬스','애플건강']]},
 {pattern:/인력|직군|인원구성/,terms:['인력','전문인력','구성','채용'],required:[['인력','채용']]},
 {pattern:/관리자.*(?:계정|등록)|(?:담당자|직원).*계정/,terms:['관리자','계정','등록','승인'],required:[['관리자'],['계정','승인']]},
 {pattern:/인센티브|상품권|보상물품|머그컵|기념품/,terms:['인센티브','물품','제공'],required:[['인센티브','물품','상품권']]},
];
export function queryConcepts(query:string){const q=query.replace(/\s/g,'');const rules=conceptRules.filter(r=>r.pattern.test(q));return queryIntent(query).app ? rules.filter(r=>r!==conceptRules[0]) : rules;}
export function queryIntent(query:string){
 const q=query.replace(/\s/g,'');
 return {registration:/등록|참가|신청|참여.*(?:가능|수있)|모집|뽑/.test(q)&&!/회원가입|일기|한끼|수동|건강정보|음식/.test(q),
 app:/앱|대시보드|회원가입|참여신청|일기|한끼|자동로그인|건강관리달력|활동량계|식사사진|식단|섭취량|방문.*예약/.test(q),
 admin:/관리자|처리|산출|실적/.test(q)};
}

export function outsideGuidelineScope(query:string){return /비트코인|암호화폐|주식.*(?:투자|수익|매매)|우주선.*(?:궤도|엔진)/.test(query);}

export function hasMultipleTasks(query:string){
 const q=query.replace(/\s/g,'');
 const tasks=[/회원가입/,/탈락.*(?:처리|관리)/,/식사일기|내한끼/,/활동량계.*(?:연결|연동)/];
 return tasks.filter(p=>p.test(q)).length>1;
}
