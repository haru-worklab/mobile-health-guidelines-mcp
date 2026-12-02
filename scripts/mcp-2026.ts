import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { guidelineIds } from '../lib/guidelines-2026';
import { createMcpServer } from '../lib/mcp';

const files = new Map(guidelineIds.map(id => [
  '/documents/' + id + '.pdf', new URL('../public/documents/' + id + '.pdf', import.meta.url),
]));
const pdfServer = createServer(async (request, response) => {
  const file = files.get(request.url ?? '');
  if (!file || !['GET', 'HEAD'].includes(request.method ?? '')) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(file);
    response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': bytes.length });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch {
    response.writeHead(500).end();
  }
});
await new Promise<void>((resolve, reject) => {
  pdfServer.once('error', reject);
  pdfServer.listen(0, '127.0.0.1', resolve);
});
const address = pdfServer.address();
if (!address || typeof address === 'string') throw new Error('PDF 주소 확인 실패');
const server = createMcpServer('http://127.0.0.1:' + address.port);
server.server.onclose = () => pdfServer.close();
process.stdin.once('end', () => pdfServer.close());
await server.connect(new StdioServerTransport());
