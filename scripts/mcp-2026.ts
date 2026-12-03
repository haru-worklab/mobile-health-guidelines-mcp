import { createServer } from 'node:http';
import { open } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { guidelineIds } from '../lib/guidelines-2026';
import { createMcpServer } from '../lib/mcp';

const files = new Map(guidelineIds.map(id => [
  '/documents/' + id + '.pdf', fileURLToPath(new URL('../public/documents/' + id + '.pdf', import.meta.url)),
]));
for (const file of files.values()) {
  const handle = await open(file).catch(() => null);
  const info = await handle?.stat().catch(() => null);
  await handle?.close();
  if (!info?.isFile() || !info.size) {
    console.error('PDF 원문이 없습니다: ' + file + '\n배포 ZIP을 다시 풀고 npm test로 확인하세요.');
    process.exit(1);
  }
}
const pdfServer = createServer(async (request, response) => {
  const file = files.get(request.url ?? '');
  if (!file || !['GET', 'HEAD'].includes(request.method ?? '')) {
    response.writeHead(404).end();
    return;
  }
  const handle = await open(file).catch(() => null);
  try {
    const info = await handle?.stat();
    if (!handle || !info?.isFile()) throw new Error('PDF 열기 실패');
    response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': info.size });
    if (request.method === 'HEAD') response.end();
    else await pipeline(handle.createReadStream({ autoClose: false }), response);
  } catch {
    if (response.headersSent) response.destroy();
    else response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('PDF 원문 파일을 열 수 없습니다. 배포 ZIP을 다시 풀어 주세요.');
  } finally {
    await handle?.close().catch(() => {});
  }
});
// 이미 받은 링크가 다음 세션에서도 열리도록 고정 포트를 먼저 쓰고, 사용 중이면 임의 포트로 넘어간다.
const listen = (port: number) => new Promise<void>((resolve, reject) => {
  pdfServer.once('error', reject);
  pdfServer.listen(port, '127.0.0.1', resolve);
});
await listen(26026).catch(() => listen(0));
const address = pdfServer.address();
if (!address || typeof address === 'string') throw new Error('PDF 주소 확인 실패');
const server = createMcpServer('http://127.0.0.1:' + address.port);
const stop = () => { pdfServer.close(); pdfServer.closeAllConnections(); };
server.server.onclose = stop;
process.stdin.once('end', stop);
await server.connect(new StdioServerTransport());
