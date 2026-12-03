import {relatedPages2026} from './topics-2026';
import {splitEvidenceSections,rankEvidenceSections} from './evidence-sections';
import {expandSearchQuery,matchedAliases,withoutAliases} from './search-vocabulary';
import {queryConcepts,queryIntent,outsideGuidelineScope,matchedTasks} from './query';
import figurePages from '../data/figure-pages-2026.json' with {type:'json'};
import corpusData from '../data/corpus.json' with { type: 'json' };

export type Document = typeof corpusData.documents[number];
export type Passage = typeof corpusData.passages[number];
// 검색 결과 한 건. 쪽 본문은 읽는 순서로 추출한 reading_text 한 벌만 싣고, 원문 추출본(text)과 앞뒤 쪽은 passage()가 제공한다.
export type Evidence = {id:string; document_id:string; pdf_page:number; printed_page:number|null; heading:string; reading_text:string; has_caution:boolean; same_content_pages?:string[]; document:Document; citation_url:string; score:number};
export const corpus = corpusData;
const synonyms: Record<string,string[]> = {
 '중도탈락':['탈락','중도','포기'], '중단':['탈락','중단'], '등록조건':['대상자','선정','등록'],
 '참여조건':['대상자','선정','등록'], '연동':['연동','연결','블루투스'],
 '기기':['디바이스','활동량계','기기'], '중간검진':['중간','검진'],
 '최종검진':['최종','검진'], '목표인원':['목표','인원'],
 '조건':['기준','선정'], '필수인력':['전문인력','인력','채용'], '동의서':['동의','개인정보'], '대상자':['대상자','참여자'], '참가':['참여','등록'], '신청':['등록','참여'], '탈락처리':['탈락','탈락관리'],
};
const ignore=new Set(['어떻게','하나요','알려줘','알려주세요','있나요','되나요','무엇인가요','언제','가능한가요','대한','관련','경우','하는','해주세요','방법','방법은','사업','보건소','모바일','헬스케어','사람','가능','가능한','어디','어디서','어디에서','이전','먹는','먹은','쓸','누구','뽑나요','안될','싶어요','궁금','운영매뉴얼','사업안내서','안내서','매뉴얼','모바일헬스케어','보건소모바일헬스케어']);
// 조사처럼 보이는 글자로 끝나는 2음절 명사. 조사를 떼면 한 글자가 되어 검색어에서 사라지므로 그대로 둔다.
const wholeNouns=new Set(['나이','한끼','결과','평가','성과','효과','경과','초과','자가','귀가','추가','불가','참가','증가','국가','여가','단가','역할','관할','강도','한도','제도','빈도','정도','중도','별도','유도','용도','지도','시도','차이','높이','길이']);
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
export function termsFor(query:string) {
 const raw=query.normalize('NFKC').toLowerCase().match(/[가-힣a-z0-9]+/g)??[];
 const terms=raw.filter(s=>!ignore.has(s)).map(s=>wholeNouns.has(s)?s:s.replace(/(인가요|하나요|되나요|해주세요|알려주세요|습니다|합니다|됩니다|입니다|나요|까요|는지|에서는|에서|에게|부터|으로|하려면|하기|할|에|하면|까지|이나|거나|하는|해야|에는|은|는|을|를|이|가|와|과|도|(?<=.{2})(?:로|의)|(?<=.[^0-9])만)$/,'' )).filter(s=>s.length>=2&&!ignore.has(s));
 const result=new Set(terms);
 for(const t of terms) for(const [key,values] of Object.entries(synonyms)) if(t.includes(key)) for(const value of values)result.add(value);
 return [...result].slice(0,30);
}
// 검색용 문자열에서만 쪽 머리글·쪽 번호·사업안내서 옆면 탭 글자를 뺀다. 원문 추출본(p.text)과 구획 위치는 그대로 둔다.
const runningHeader=/^2026년 보건소 모바일 헬스케어 (?:사업안내서|운영매뉴얼)$/;
const marginTab=/^(?:Ⅰ 사업개요|Ⅱ 운영방법|Ⅲ 행정사항|Ⅳ|개|인|정|보 보호|Ⅴ 관련서식|Ⅵ 부록 ·참고자료)$/;
function searchable(p:Passage){
 const lines=p.text.split('\n').map(line=>line.trim());
 const body=normalize(lines.filter((line,i)=>!(runningHeader.test(line)
  ||(/^\d+$/.test(line)&&(i===0||runningHeader.test(lines[i+1]??'')))
  ||(p.document_id==='guide-2026'&&marginTab.test(line)))).join('\n'));
 // 원문 대조로 고쳐 쓴 제목(계속 쪽, 이미지 표)은 본문에 없으므로 검색 대상에 더한다.
 const heading=normalize(p.heading);
 return body.includes(heading)?body:heading+body;
}
const indexPage=(p:Passage)=>({p,sections:splitEvidenceSections(p.id,p.text),text:searchable(p),doc:corpus.documents.find(d=>d.id===p.document_id)!});
const index=[...corpus.passages,...figurePages].map(indexPage);
// 간지·목차처럼 색인에서 빠진 쪽은 건너뛰고 같은 문서의 가장 가까운 쪽을 앞뒤 근거로 잇는다.
const pagesByDocument=new Map(corpus.documents.map(d=>[d.id,index.filter(x=>x.doc===d).sort((a,b)=>a.p.pdf_page-b.p.pdf_page)]));
function adjacent(p:Passage){
 const pages=pagesByDocument.get(p.document_id)!;const i=pages.findIndex(x=>x.p.id===p.id);
 return {previous:pages[i-1]?.p??null,next:pages[i+1]?.p??null};
}
// 직군별 장에 되풀이되는 같은 흐름도 쪽(운영매뉴얼 12·26·82·120·176쪽 등)을 한 결과로 묶기 위한 5글자 조각 비교.
const shingleCache=new Map<string,Set<string>>();
function shingles(id:string,text:string){
 let set=shingleCache.get(id);
 if(!set){set=new Set();for(let i=0;i+5<=text.length;i++)set.add(text.slice(i,i+5));shingleCache.set(id,set);}
 return set;
}
function sameContent(a:{id:string;text:string},b:{id:string;text:string}){
 if(Math.abs(a.text.length-b.text.length)>0.15*Math.max(a.text.length,b.text.length))return false;
 const x=shingles(a.id,a.text),y=shingles(b.id,b.text);let shared=0;
 for(const piece of x)if(y.has(piece))shared++;
 return shared/(x.size+y.size-shared)>=0.85;
}
export class InputError extends Error {constructor(public code:string,message:string){super(message);}}
export function validateQuestion(query:unknown):string {
 // 풀어쓴 한글(NFD)·전각 문자를 먼저 합쳐 길이 확인, 개인정보 확인, 검색이 모두 같은 글자를 보게 한다.
 const question=typeof query==='string'?query.normalize('NFKC').trim():'';
 if(question.length<2||question.length>500)throw new InputError('invalid_query','질문은 2~500자로 입력하세요.');
 if(/(?<!\d)(?:\+?82[-.\s]*\(?0?|\(?0)1[016789]\)?(?:\s*[-.]\s*|\s)?\d{3,4}(?:\s*[-.]\s*|\s)?\d{4}(?!\d)|(?<!\d)\d{6}\s*[-\s]?\s*[1-8]\d{6}(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(question))throw new InputError('personal_data','연락처·주민등록번호·이메일을 제외한 질문을 입력하세요.');
 return question;
}
export function documents(){return {version:corpus.version,notice:corpus.notice,documents:corpus.documents};}
export function changes(){return {version:corpus.version,status:corpus.change_review_status,changes:corpus.changes,message:'색인에 수록한 자료의 교체·관리 이력입니다. 사업 지침 내용의 개편사항은 search_guidelines에서 "주요 개편사항"으로 검색하세요. 전체 정오표·개정 조항의 담당자 검토가 완료되었다는 뜻은 아닙니다.'};}
export function passage(id:string){
 const found=index.find(x=>x.p.id===id);
 if(!found)return null;
 const {previous,next}=adjacent(found.p);
 const neighbors=[previous,next].filter(x=>x!==null).map(x=>({id:x.id,heading:x.heading,pdf_page:x.pdf_page}));
 return {...found.p,previous_id:previous?.id??null,next_id:next?.id??null,document:found.doc,citation_url:`${found.doc.pdf_url}#page=${found.p.pdf_page}`,neighbors};
}
// 숫자를 연도로 읽는 조건: 20xx년(도) 또는 단위가 붙지 않은 20xx, 그리고 xx년도 / 기간이 아닌 xx년.
// '2000 kcal', '2050명', '10년 이상', '30년 흡연', '65년생'은 연도가 아니다. 단위 없는 'xx년'은 사업이 있던 16~29년만 연도로 본다('10년 보관'은 기간).
const yearUnit=/^(?:kcal|cal|칼로리|킬로칼로리|걸음|보|원|만원|천원|억원|만|천|명|개|건|회|번|점|분|초|세|살|세대|mg|g|kg|ml|l|cc|cm|mm|mmhg|iu|포인트|p|%)(?:[은는이가을를도의에]|으로|로|씩|이상|이하|미만|이내|정도|쯤|까지|부터|짜리|에게|이면|권)*$/i;
const yearSpan=/^(?:(?:간|동안|째|생|된|이상|이하|이내|미만|초과|전|후|뒤|마다|씩|쯤|가량|정도)(?:[은는이가을를도의에]|부터|까지|으로|로)?$|차(?:에|는|부터|까지)?$|넘|경과|흡연|근무|경력|근속)/;
const yearSpanBefore=/(?:흡연|경력|근무|근속|최근|지난|향후|약|매|만)\s*$/;
// 2026년판 본문이 그대로 인용하는 다른 연도('2025 한국인 영양소 섭취기준', '2025년 3월 29일')는 판본 요청이 아니다.
function quotedFromCorpus(rest:string,digits:number){
 const text=normalize(rest);
 // 연도 바로 뒤에 사업·문서 이름이나 또 다른 연도가 오면 지난 판본을 가리키는 말이다(추진경과의 '2023년 보건소 모바일 헬스케어 사업 실시', 개편사항 표의 '2025년 2026년'과 겹쳐도 인용으로 보지 않는다).
 if(new RegExp(`^\\d{${digits}}(?:년도?)?의?(?:보건소|모바일|헬스케어|사업|지침|안내서|운영매뉴얼|매뉴얼|(?:20)?\\d{2}년)`).test(text))return false;
 const phrase=text.slice(0,digits+6);
 return phrase.length>=digits+4&&index.some(x=>x.text.includes(phrase));
}
export function yearsIn(query:string){
 const q=query.normalize('NFKC');const years=new Set<number>();
 const add=(year:number,m:RegExpMatchArray)=>{if(year===2026||!quotedFromCorpus(q.slice(m.index),m[1].length))years.add(year);};
 for(const m of q.matchAll(/(?<![0-9]|[0-9],)(20[0-9]{2}|[0-9]{2})(?![0-9]|,[0-9]{3})(\s*(?:년도|연도|학년도|년))?\s*([a-z%가-힣]*)/gi)){
  const [,num,yearWord,next='']=m;
  if(num.length===4){if(yearWord?!next.startsWith('생'):!yearUnit.test(next))add(Number(num),m);}
  else if(yearWord&&(yearWord.trim()!=='년'||(Number(num)>=16&&Number(num)<=29&&!yearSpan.test(next)&&!yearSpanBefore.test(q.slice(0,m.index)))))add(2000+Number(num),m);
 }
 return [...years];
}
const compactLayout=(layout:string)=>layout.replace(/[ \t]{3,}/g,'  ').replace(/\n{3,}/g,'\n\n').trim();
export function search(input:{query:unknown;year?:number;limit?:number},allowedDocuments:readonly string[]) {
 const query=validateQuestion(input.query);
 const searchQuery=expandSearchQuery(query);
 const requestedYears=yearsIn(query);
 const year=input.year??requestedYears[0]??2026;
 if(!Number.isInteger(year)||year<2000||year>2100)throw new InputError('invalid_year','적용 연도를 확인하세요.');
 const limit=input.limit??5;
 if(!Number.isInteger(limit)||limit<1||limit>10)throw new InputError('invalid_limit','결과 수는 1~10입니다.');
 const base={query,year,version:corpus.version,notice:corpus.notice,results:[] as Evidence[],status:'ok',message:''};
 // year를 직접 지정하면 판본 선택으로 보고, 질문 속 다른 연도는 검색어로만 쓴다(2026년 지침도 2025년 날짜를 인용한다).
 const otherYears=requestedYears.filter(y=>y!==year);
 const yearHint=' 2026년 지침 안에서 다른 연도가 언급된 내용을 찾으려면 year에 2026을 지정하세요.';
 if(input.year===undefined&&requestedYears.length>1)return {...base,status:'needs_clarification',message:'질문에 여러 연도가 포함되어 있습니다. 한 연도를 지정해 주세요.'+yearHint};
 if(year!==2026)return {...base,status:'unsupported_year',message:'이 도구는 2026년 자료만 지원합니다.'+(input.year===undefined?yearHint:'')};
 if(outsideGuidelineScope(query))return {...base,status:'no_evidence',message:'보건소 모바일 헬스케어 지침의 업무 범위를 벗어난 질문입니다.'};
 const pool=index.filter(x=>allowedDocuments.includes(x.doc.id)&&x.doc.year===year&&x.doc.lifecycle==='active'&&x.p.page_role!=='contents');
 const concepts=queryConcepts(searchQuery);const intent=queryIntent(searchQuery);
 const baseTerms=termsFor(searchQuery).filter(t=>!(requestedYears.includes(year)&&(t===String(year)||t===year+'년'||t===year%100+'년')));
 const terms=[...new Set([...baseTerms,...concepts.flatMap(c=>c.terms)])];
 if(!terms.length)return {...base,status:'needs_clarification',message:'찾으려는 업무나 기준을 구체적으로 입력하세요.'};
 // 질문에 쓴 표현(예: 스마트밴드)이 원문에 그대로 있으면 점수에 더한다. 없는 쪽을 떨어뜨리지는 않는다.
 // 다만 함께 물은 다른 낱말(분실, 반납)이 하나도 없는 쪽에는 더하지 않아, 같은 두 쪽이 모든 질문의 맨 위를 차지하지 않게 한다.
 const literalTerms=matchedAliases(query).filter(alias=>!terms.includes(alias));
 const ownTerms=literalTerms.length?termsFor(withoutAliases(query)):[];
 const idf=(t:string)=>{const frequency=pool.filter(x=>x.text.includes(t)).length;return Math.log(1+(pool.length-frequency+0.5)/(frequency+0.5));};
 const weights=new Map([...terms,...literalTerms].map(t=>[t,idf(t)]));
 const relatedPages=relatedPages2026(searchQuery);
 const ranked=pool.map(({p,sections,text,doc})=>{
   const related = relatedPages.indexOf(p.id);
   if(related < 0 && concepts.some(c=>c.required.some(group=>!group.some(t=>text.includes(t)))))return null;
   if(related < 0 && intent.app&&!concepts.length&&baseTerms.filter(t=>text.includes(t)).length/baseTerms.length<0.5)return null;
   // 판권 쪽의 고쳐 쓴 제목(등록일·발행일)은 제목 가점에서 뺀다. 본문에는 그대로 있어 검색은 된다.
   const heading=/^판권/.test(p.heading)?'':normalize(p.heading);
   let score=0;
   const count=(list:string[])=>list.filter(t=>{if(!text.includes(t))return false;
    const tf=text.split(t).length-1;const weight=weights.get(t)!;
    score+=weight*(tf*2.2)/(tf+1.2*(0.25+0.75*text.length/900));
    if(heading.includes(t))score+=weight*1.6;
    return true;
   }).length;
   const matched=count(terms),literal=!ownTerms.length||ownTerms.some(t=>text.includes(t))?count(literalTerms):0;
   const ratio=Math.min(1,(matched+literal)/terms.length);
   if(related < 0 && (!(matched+literal)||(!concepts.length && ratio<0.5)))return null;
   score*=0.5+ratio;
   if(doc.kind==='사업 안내서')score*=1.12;
   if(intent.registration){if(/등록|선정|모집/.test(text))score*=1.7;if(/등록기준|등록이가능|대상자등록/.test(text))score*=1.4;}
   if(intent.app&&doc.kind==='앱 매뉴얼')score*=1.6;
   if(intent.admin&&doc.kind==='운영매뉴얼')score*=1.25;
   const has_caution=rankEvidenceSections(sections,terms).filter(r=>r.score>0).slice(0,3).some(r=>r.section.has_caution);
   const hit:Evidence={id:p.id,document_id:p.document_id,pdf_page:p.pdf_page,printed_page:p.printed_page,heading:p.heading,reading_text:compactLayout(p.reading_text),has_caution,document:doc,citation_url:`${doc.pdf_url}#page=${p.pdf_page}`,score:Math.round(score*100)/100};
   return {hit,id:p.id,text};
 }).filter(x=>x!==null).sort((a,b)=>{
   const priority = (id: string) => relatedPages.includes(id) ? relatedPages.indexOf(id) : relatedPages.length;
   return priority(a.id)-priority(b.id) || b.hit.score-a.hit.score;
 });
 // 여러 업무를 함께 물으면 그 업무를 모두 다루는 쪽만 남긴다. 하나도 없으면 나누어 묻도록 안내한다.
 const tasks=matchedTasks(searchQuery);const multipleTasks=tasks.length>1;
 const kept:typeof ranked=[];
 for(const candidate of ranked){
   if(multipleTasks&&!tasks.every(task=>task.test(candidate.text)))continue;
   const twin=kept.find(k=>k.hit.document_id===candidate.hit.document_id&&sameContent(k,candidate));
   if(twin)(twin.hit.same_content_pages??=[]).push(candidate.id);
   else if(kept.length<limit)kept.push(candidate);
 }
 const results=kept.map(k=>k.hit);
 if(!results.length)return multipleTasks
  ? {...base,status:'needs_clarification',message:'서로 다른 업무가 포함되어 있습니다. 회원가입, 탈락 처리 등 한 업무씩 나누어 검색해 주세요.'}
  : {...base,status:'no_evidence',message:'관련 근거를 찾지 못했습니다. 표현을 바꾸거나 담당 부서에 확인하세요.'};
 return {...base,results,message:'원문 근거입니다. 관련 조건과 앞뒤 페이지를 함께 확인하세요.'
  +(multipleTasks?' 질문에 여러 업무가 포함되어 함께 다루는 쪽만 찾았습니다. 빠진 내용은 한 업무씩 나누어 검색해 주세요.':'')
  +(otherYears.length?` 질문의 ${otherYears.join('·')}년은 검색어로만 사용했습니다. 결과는 ${year}년 지침입니다.`:'')};
}
