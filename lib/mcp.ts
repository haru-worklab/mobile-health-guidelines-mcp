import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
import {InputError} from './knowledge';
import {guidelines2026, guidelineIds} from './guidelines-2026';
import pkg from '../package.json' with {type:'json'};
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const output=(data:object)=>({content:[{type:'text' as const,text:JSON.stringify(data)}],structuredContent:data as Record<string,unknown>});
export function createMcpServer(pdfOrigin: string){
 const source = guidelines2026(pdfOrigin);
 const server=new McpServer({name:'mobile-health-guidelines-2026',version:pkg.version},{instructions:'보건소 모바일 헬스케어 공개 지침 검색. 개발 검증용입니다. 항상 적용 연도와 원문 근거를 확인하고 출처를 표시하세요. 근거 부재·충돌·미등록 연도에는 일반 지식으로 사업 기준을 보완하지 마세요. 표와 각주는 PDF에서 확인하세요. citation_url은 이 PC에서 MCP가 실행 중일 때만 열리는 로컬 링크이므로 답변에는 문서명과 쪽수를 함께 적으세요. 개인정보를 도구에 전달하지 마세요. 이 지침이 인용하는 법령(국민건강증진법, 지역보건법, 개인정보 보호법 등)은 발행 시점의 발췌이거나 조문 번호뿐입니다. 조문 내용이나 현행 여부를 답할 때는 법령 조회 도구(예: korean-law의 search_law, get_law_text)가 연결되어 있으면 그 도구로 확인하고, 없으면 조문을 기억으로 옮겨 적지 말고 국가법령정보센터 확인이 필요하다고 알리세요. 지침과 현행 법령이 다르면 둘을 나란히 제시하고 담당 부서 확인을 권하세요. 법령 조회 도구에도 개인정보를 넣지 마세요.'});
 server.registerTool('search_guidelines',{title:'사업 지침 검색',description:'질문과 관련된 원문 쪽을 검색합니다. 2026년판 3종만 검색하며 다른 연도는 지원하지 않습니다. 결과의 reading_text는 쪽을 읽는 순서로 추출한 본문이고, has_caution은 질문과 맞는 부분에 단서·예외 문구(※, 단, 다만, 불가 등)가 있다는 표시입니다. same_content_pages는 같은 내용이 되풀이되는 다른 쪽입니다. 표·그림이 많은 쪽은 추출 순서가 어긋날 수 있으니 PDF로 확인하세요. 결과는 답변의 확정적 판단이 아닌 원문 근거입니다.',inputSchema:{
  document_id:z.enum(guidelineIds).optional().describe('guide-2026=사업안내서, operations-2026=운영매뉴얼, app-chaeum-2026=채움건강 앱 매뉴얼. 생략하면 3종 전체'),
  // 길이는 글자를 합친 뒤(NFKC) 2~500자로 다시 확인한다. 풀어쓴 한글은 글자 수가 두세 배로 세어지므로 여기서는 넉넉히 받는다.
  query:z.string().min(1).max(2000).describe('한국어 질문(2~500자). 한 번에 한 가지 업무만'),
  year:z.number().int().min(2000).max(2100).optional().describe('적용 연도. 2026만 지원하며 다른 값은 unsupported_year로 응답합니다. 생략하면 질문에 적힌 연도를 따르고, 없으면 2026입니다. 2026년 지침 안에서 다른 연도가 언급된 내용(예: 2025년 종료자의 재등록)을 찾을 때는 2026을 지정하세요'),
  limit:z.number().int().min(1).max(10).optional().describe('결과 수. 기본 5, 최대 10'),
 },annotations},async args=>{
  try{return output(source.search(args));}catch(e){return {...output({status:e instanceof InputError?e.code:'service_error',message:e instanceof InputError?e.message:'검색 실패'}),isError:true};}
 });
 server.registerTool('get_passage',{title:'원문 근거 조회',description:'검색 결과의 근거 ID로 한 쪽의 원문 추출본(text), 표 배치를 살린 reading_text, 앞뒤 쪽 ID를 조회합니다. ID의 pNNN은 PDF 쪽수입니다. 본문 속 "p 68" 같은 참조는 책자 쪽수(printed_page)이며, 사업안내서는 PDF 쪽수 = 책자 쪽수 + 4입니다. text는 PDF 내부 순서라 단계 순서가 섞일 수 있으니 순서는 reading_text나 PDF로 확인하세요.',inputSchema:{id:z.string().max(100).describe('검색 결과의 id. 예: guide-2026-p018')},annotations},async({id})=>{const p=source.passage(id);return p?output(p):{...output({status:'not_found',message:'등록되지 않은 근거 ID입니다. 검색 결과의 id(예: guide-2026-p018)를 그대로 넣으세요.'}),isError:true};});
 server.registerTool('list_documents',{title:'등록 문서 목록',description:'문서의 연도·출처·검토 상태를 확인합니다.',inputSchema:{},annotations},async()=>output(source.documents()));
 server.registerTool('get_changes',{title:'자료 교체 기록',description:'색인에 등록된 PDF 판본의 교체 기록만 반환합니다. 사업 지침 내용의 개편사항은 여기에 없으므로 search_guidelines에서 "주요 개편사항"으로 검색하세요. 미검토 상태는 변경사항이 없다는 의미가 아닙니다.',inputSchema:{},annotations},async()=>output(source.changes()));
 return server;
}
