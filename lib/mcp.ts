import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
import {InputError,categories} from './knowledge';
import {guidelines2026, guidelineIds} from './guidelines-2026';
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const output=(data:object)=>({content:[{type:'text' as const,text:JSON.stringify(data)}],structuredContent:data as Record<string,unknown>});
export function createMcpServer(pdfOrigin: string){
 const source = guidelines2026(pdfOrigin);
 const server=new McpServer({name:'mobile-health-guidelines-2026',version:'0.1.0'},{instructions:'보건소 모바일 헬스케어 공개 지침 검색. 개발 검증용입니다. 항상 적용 연도와 원문 근거를 확인하고 출처를 표시하세요. 근거 부재·충돌·미등록 연도에는 일반 지식으로 사업 기준을 보완하지 마세요. 표와 각주는 PDF에서 확인하세요. 개인정보를 도구에 전달하지 마세요.'});
 server.registerTool('search_guidelines',{title:'사업 지침 검색',description:'질문과 관련된 원문 페이지를 검색합니다. 기본 연도는 2026년입니다. 결과는 답변의 확정적 판단이 아닌 원문 근거입니다.',inputSchema:{document_id:z.enum(guidelineIds).optional(),query:z.string().min(2).max(500),year:z.number().int().min(2000).max(2100).optional(),category:z.enum(categories).optional(),limit:z.number().int().min(1).max(10).optional()},annotations},async args=>{
  try{return output(source.search(args));}catch(e){return {...output({status:e instanceof InputError?e.code:'service_error',message:e instanceof InputError?e.message:'검색 실패'}),isError:true};}
 });
 server.registerTool('get_passage',{title:'원문 근거 조회',description:'검색 결과의 근거 ID로 전체 페이지와 앞뒤 근거 ID를 조회합니다.',inputSchema:{id:z.string().max(100)},annotations},async({id})=>{const p=source.passage(id);return p?output(p):{...output({status:'not_found',message:'등록되지 않은 근거 ID입니다.'}),isError:true};});
 server.registerTool('list_documents',{title:'등록 문서 목록',description:'문서의 연도·출처·검토 상태를 확인합니다.',inputSchema:{},annotations},async()=>output(source.documents()));
 server.registerTool('get_changes',{title:'개정 이력 확인',description:'등록된 개정 이력을 반환합니다. 미검토 상태는 변경사항이 없다는 의미가 아닙니다.',inputSchema:{},annotations},async()=>output(source.changes()));
 return server;
}
