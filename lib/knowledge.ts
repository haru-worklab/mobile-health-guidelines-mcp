import {relatedPages2026} from './topics-2026';
import {splitEvidenceSections,rankEvidenceSections,type EvidenceSection} from './evidence-sections';
import {expandSearchQuery} from './search-vocabulary';
import {queryConcepts,queryIntent,outsideGuidelineScope,hasMultipleTasks} from './query';
import figurePages from '../data/figure-pages-2026.json' with {type:'json'};
import corpusData from '../data/corpus.json' with { type: 'json' };

export type Document = typeof corpusData.documents[number];
export type Passage = typeof corpusData.passages[number];
export type Evidence = Passage & {document: Document; citation_url: string; score: number; matched_sections?:EvidenceSection[]};
export const corpus = corpusData;
export const categories = ['전체', '모집·등록', '서비스 운영', '중도탈락·종료', '실적·평가', '앱·기기', '서식·행정'] as const;
export type Category = typeof categories[number];
const categoryTerms: Record<Category,string[]> = {
 '전체':[], '모집·등록':['대상자','참여자','등록','제외','선정','모집'],
 '서비스 운영':['상담','검진','서비스','주차','간호사','영양사','운동'],
 '중도탈락·종료':['탈락','중단','종료','완료','추후'],
 '실적·평가':['실적','성과','지표','산출','평가','등록률'],
 '앱·기기':['블루투스','활동량계','연동','로그인','앱','디바이스'],
 '서식·행정':['동의','서식','예산','집행','인력','개인정보'],
};
const synonyms: Record<string,string[]> = {
 '중도탈락':['탈락','중도','포기'], '중단':['탈락','중단'], '등록조건':['대상자','선정','등록'],
 '참여조건':['대상자','선정','등록'], '연동':['연동','연결','블루투스'],
 '기기':['디바이스','활동량계','기기'], '중간검진':['중간','검진'],
 '최종검진':['최종','검진'], '목표인원':['목표','인원'],
 '조건':['기준','선정'], '필수인력':['전문인력','인력','채용'], '동의서':['동의','개인정보'], '대상자':['대상자','참여자'], '참가':['참여','등록'], '신청':['등록','참여'], '탈락처리':['탈락','탈락관리'],
};
const ignore=new Set(['어떻게','하나요','알려줘','알려주세요','있나요','되나요','무엇인가요','언제','가능한가요','대한','관련','경우','하는','해주세요','방법은','사업','보건소','모바일','헬스케어','기준은','사람','가능','가능한','어디','어디에서','이전','먹는','먹은','쓸','누구','뽑나요','안될','싶어요']);
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
export function termsFor(query:string) {
 const raw=query.normalize('NFKC').toLowerCase().match(/[가-힣a-z0-9]+/g)??[];
 const terms=raw.filter(s=>!ignore.has(s)).map(s=>['나이','한끼'].includes(s)?s:s.replace(/(인가요|하나요|되나요|해주세요|알려주세요|에서는|에서|으로|하려면|하기|할|에|하면|까지|이나|거나|하는|해야|에는|은|는|을|를|이|가|와|과|도)$/,'' )).filter(s=>s.length>=2&&!ignore.has(s));
 const result=new Set(terms);
 for(const t of terms) for(const [key,values] of Object.entries(synonyms)) if(t.includes(key)) for(const value of values)result.add(value);
 return [...result].slice(0,30);
}
const indexPage=(p:Passage)=>({p,sections:splitEvidenceSections(p.id,p.text),text:normalize(p.text),doc:corpus.documents.find(d=>d.id===p.document_id)!});
const index=corpus.passages.map(indexPage);
const scopedIndex=[...index,...figurePages.map(indexPage)];
export class InputError extends Error {constructor(public code:string,message:string){super(message);}}
export function validateQuestion(query:unknown):string {
 if(typeof query!=='string'||query.trim().length<2||query.length>500)throw new InputError('invalid_query','질문은 2~500자로 입력하세요.');
 if(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b|\b\d{6}[-\s]?[1-4]\d{6}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(query))throw new InputError('personal_data','연락처·주민등록번호·이메일을 제외한 질문을 입력하세요.');
 return query.trim();
}
export function documents(){return {version:corpus.version,notice:corpus.notice,documents:corpus.documents};}
export function changes(){return {version:corpus.version,status:corpus.change_review_status,changes:corpus.changes,message:'자료 교체·관리 이력을 제공합니다. 전체 정오표·개정 조항의 담당자 검토가 완료되었다는 뜻은 아닙니다.'};}
export function passage(id:string, includeFigures=false){
 const pages=includeFigures ? scopedIndex : index;
 const found=pages.find(x=>x.p.id===id);
 if(!found)return null;
 const adjacent=(offset:number)=>pages.find(x=>x.p.document_id===found.p.document_id && x.p.pdf_page===found.p.pdf_page+offset)?.p.id ?? null;
 const previous_id=includeFigures ? adjacent(-1) : found.p.previous_id;
 const next_id=includeFigures ? adjacent(1) : found.p.next_id;
 const neighbors=[previous_id,next_id].filter(Boolean).map(id=>pages.find(x=>x.p.id===id)).filter(x=>!!x).map(x=>({id:x!.p.id,heading:x!.p.heading,pdf_page:x!.p.pdf_page}));
 return {...found.p,previous_id,next_id,document:found.doc,citation_url:`${found.doc.pdf_url}#page=${found.p.pdf_page}`,neighbors};
}
export function search(input:{query:unknown;year?:number;category?:string;limit?:number},trustedHints:string[]=[],allowedDocuments?:readonly string[]) {
 const query=validateQuestion(input.query);
 const searchQuery=expandSearchQuery(query);
 const category=input.category??'전체';
 if(!categories.includes(category as Category))throw new InputError('invalid_category','지원되지 않는 업무 분류입니다.');
 const requestedYears=allowedDocuments
  ? [...new Set(Array.from(query.normalize('NFKC').matchAll(/(?<![0-9])(?:20([0-9]{2})(?![0-9])|([0-9]{2})(?=\s*년))/g), m => 2000 + Number(m[1] ?? m[2])))]
  : [...new Set((query.match(/\b20\d{2}\b/g)??[]).map(Number))];
 const year=input.year??requestedYears[0]??2026;
 if(!Number.isInteger(year)||year<2000||year>2100)throw new InputError('invalid_year','적용 연도를 확인하세요.');
 const limit=input.limit??5;
 if(!Number.isInteger(limit)||limit<1||limit>10)throw new InputError('invalid_limit','결과 수는 1~10입니다.');
 const base={query,year,category,version:corpus.version,notice:corpus.notice,results:[] as Evidence[],status:'ok',message:''};
 if(requestedYears.length>1||(input.year!==undefined&&requestedYears.length===1&&requestedYears[0]!==input.year))return {...base,status:'needs_clarification',message:'질문의 연도와 선택한 연도가 다르거나 여러 연도가 포함되어 있습니다. 한 연도를 지정해 주세요.'};
 if(allowedDocuments && year !== 2026)return {...base,status:'unsupported_year',message:'이 도구는 2026년 자료만 지원합니다.'};
 if(hasMultipleTasks(searchQuery))return {...base,status:'needs_clarification',message:'서로 다른 업무가 포함되어 있습니다. 회원가입, 탈락 처리 등 한 업무씩 나누어 검색해 주세요.'};
 const pool=(allowedDocuments ? scopedIndex : index).filter(x=>(!allowedDocuments || allowedDocuments.includes(x.doc.id))&&x.doc.year===year&&x.doc.lifecycle==='active'&&x.p.page_role!=='contents');
 if(!pool.length)return {...base,status:'unsupported_year',message:`${year}년 지침은 등록되어 있지 않습니다. 다른 연도 지침으로 대체하지 않습니다.`};
 if(outsideGuidelineScope(query))return {...base,status:'no_evidence',message:'보건소 모바일 헬스케어 지침의 업무 범위를 벗어난 질문입니다.'};
 const concepts=[...new Set([...queryConcepts(searchQuery),...trustedHints.flatMap(h=>queryConcepts(h))])];const intent=queryIntent(searchQuery);
 const hintTerms=trustedHints.flatMap(h=>termsFor(expandSearchQuery(h)));
 const numericConstraints=trustedHints.length?(query.match(/\d+(?:\.\d+)?/g)??[]).filter(n=>!/^20\d{2}$/.test(n)):[];
 const baseTerms=termsFor(searchQuery).filter(t=>!/^20\d{2}년?$/.test(t));
 const terms=[...new Set([...baseTerms,...hintTerms,...concepts.flatMap(c=>c.terms)])];
 if(!terms.length)return {...base,status:'needs_clarification',message:'찾으려는 업무나 기준을 구체적으로 입력하세요.'};
 const frequencies=terms.map(t=>pool.filter(x=>x.text.includes(t)).length);
 const relatedPages = allowedDocuments ? relatedPages2026(query) : [];
 const results=pool.map<Evidence|null>(({p,sections,text,doc})=>{
   if(category!=='전체'&&!categoryTerms[category as Category].some(t=>text.includes(t)))return null;
   const related = relatedPages.indexOf(p.id);
   if(related < 0 && concepts.some(c=>c.required.some(group=>!group.some(t=>text.includes(t)))))return null;
   if(numericConstraints.some(n=>!Array.from(p.text.replace(/(?<=\d),(?=\d)/g,'').matchAll(/\d+(?:\.\d+)?/g),m=>m[0]).includes(n)))return null;
   if(trustedHints.length&&!hintTerms.some(t=>text.includes(t)))return null;
   if(related < 0 && intent.app&&baseTerms.filter(t=>text.includes(t)).length/baseTerms.length<0.5)return null;
   let score=0,matched=0;
   terms.forEach((t,i)=>{if(!text.includes(t))return;matched++;
    const tf=text.split(t).length-1;
    const idf=Math.log(1+(pool.length-frequencies[i]+0.5)/(frequencies[i]+0.5));
    score+=idf*(tf*2.2)/(tf+1.2*(0.25+0.75*text.length/900));
    if(normalize(p.heading).includes(t))score+=idf*1.6;
   });
   const ratio=matched/terms.length;
   if(related < 0 && (!matched||(!concepts.length&&(trustedHints.length?hintTerms.filter(t=>text.includes(t)).length/Math.max(1,hintTerms.length)<0.5:ratio<0.5))))return null;
   score*=0.5+ratio;
   if(doc.kind==='사업 안내서'&&category!=='앱·기기')score*=1.12;
   if(intent.registration){if(/등록|선정|모집/.test(text))score*=1.7;if(/등록기준|등록이가능|대상자등록/.test(text))score*=1.4;}
   if(intent.app&&doc.kind==='앱 매뉴얼')score*=1.6;
   if(intent.admin&&doc.kind==='운영매뉴얼')score*=1.25;
   if((p as {page_role?:string}).page_role==='contents')score*=0.15;
   const matched_sections=rankEvidenceSections(sections,terms).filter(r=>r.score>0).slice(0,3).map(r=>r.section);
   return {...p,matched_sections,document:doc,citation_url:`${doc.pdf_url}#page=${p.pdf_page}`,score:Math.round(score*100)/100};
 }).filter((x):x is Evidence=>x!==null).sort((a,b)=>{
   const priority = (item: Evidence) => relatedPages.includes(item.id) ? relatedPages.indexOf(item.id) : relatedPages.length;
   return priority(a)-priority(b) || b.score-a.score;
 }).slice(0,limit);
 return {...base,results,status:results.length?'ok':'no_evidence',message:results.length?'원문 근거입니다. 관련 조건과 앞뒤 페이지를 함께 확인하세요.':'관련 근거를 찾지 못했습니다. 표현을 바꾸거나 담당 부서에 확인하세요.'};
}
