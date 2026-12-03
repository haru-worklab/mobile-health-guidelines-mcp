/** Search-only vocabulary. Related wording does not imply equivalent policy. */
export const searchVocabulary = [
 {canonical:'전문인력',aliases:['사업운영인력','운영인력','담당인력','수행인력','사업인력','전담직원']},
 {canonical:'관리자 등록',aliases:['관리자계정신청','관리자계정발급','관리자계정생성','관리자계정','담당자계정','직원계정','업무계정']},
 {canonical:'대상자 등록 조건',aliases:['참여자격','참가자격','신청자격','모집자격','참여대상','참가대상','등록자격']},
 {canonical:'재등록',aliases:['다시참여','다시신청','재신청']},
 {canonical:'중도탈락',aliases:['참여중단','서비스중단','참여포기','사업중도포기']},
 {canonical:'최초 검진',aliases:['초기검진','첫검진','첫번째검진','사전검진']},
 {canonical:'중간검진',aliases:['중간검사','중간건강검진']},
 {canonical:'최종검진',aliases:['마지막검진','종료검진','최종건강검진']},
 {canonical:'활동량계',aliases:['스마트밴드','걸음수측정기','걸음수기기','만보기']},
 {canonical:'연동',aliases:['페어링','블루투스연결']},
 {canonical:'반납',aliases:['기기회수','활동량계회수','기기반환']},
 {canonical:'인센티브',aliases:['참여보상','보상물품','포상품']},
 {canonical:'예산 편성',aliases:['사업비편성','예산편성기준']},
 {canonical:'개인정보 보호 서약서',aliases:['개인정보보호각서','보안서약서']},
] as const;
const entries=searchVocabulary.flatMap(group=>group.aliases.map(alias=>({alias,canonical:group.canonical}))).sort((a,b)=>b.alias.length-a.alias.length);
// 띄어 쓴 표현은 낱말 첫머리에서만 인정한다('보건소만 보기'≠만보기, '현재 신청'≠재신청). 붙여 쓴 표현은 그대로 찾는다.
// '참여대상자'는 이미 '대상자'이므로 바꾸지 않는다. 그 밖의 '-자'(참여포기자, 참여중단자)는 같은 뜻으로 바꾼다.
const alternative=(alias:string,spacedOut:boolean)=>(spacedOut?alias.split('').join('\\s*'):alias)+(alias.endsWith('대상')?'(?!자)':'');
const pattern=new RegExp('(?:(?<![가-힣])(?:'+entries.map(e=>alternative(e.alias,true)).join('|')+')|'+entries.map(e=>alternative(e.alias,false)).join('|')+')','g');
/** Match across spaces, once per span; retain the remainder of the question verbatim. */
export function expandSearchQuery(query:string){
 return query.normalize('NFKC').replace(pattern,match=>` ${entries.find(e=>e.alias===match.replace(/\s/g,''))!.canonical} `).replace(/\s+/g,' ').trim();
}
/** 질문에 실제로 쓰인 별칭. 원문에도 같은 표현이 있을 수 있어(스마트밴드, 서비스중단, 사전검진) 검색 점수에 따로 쓴다. */
export function matchedAliases(query:string){
 return [...new Set(Array.from(query.normalize('NFKC').matchAll(pattern),m=>m[0].replace(/\s/g,'')))];
}
/** 별칭을 뺀 나머지 질문. 사용자가 별칭과 함께 쓴 다른 낱말을 가려내는 데 쓴다. */
export function withoutAliases(query:string){
 return query.normalize('NFKC').replace(pattern,' ');
}
