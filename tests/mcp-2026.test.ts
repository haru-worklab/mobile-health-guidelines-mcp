import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('2026 전용 stdio 검색과 PDF 원문 대조', async () => {
  const client = new Client({ name: 'local-check', version: '1' });
  const transport = new StdioClientTransport({
    command: process.execPath, cwd: tmpdir(),
    args: [fileURLToPath(new URL('../start.mjs', import.meta.url))],
  });
  const call = async (name: string, args = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent as Record<string, unknown>;
  try {
    await client.connect(transport);
    assert.equal((await client.listTools()).tools.length, 4);
    const docs = (await call('list_documents')).documents as {id:string;sha256:string}[];
    assert.deepEqual(docs.map(d => d.id), ['guide-2026', 'operations-2026', 'app-chaeum-2026']);
    const queries = ['자가관리군 건강위험군', '관리자 신규 계정 등록', '서비스 참여신청'];
    for (const [i, doc] of docs.entries()) {
      const result = await call('search_guidelines', {query: queries[i], document_id: doc.id});
      const hits = result.results as {id:string;document_id:string}[];
      assert.ok(hits.length && hits.every(hit => hit.document_id === doc.id));
      const page = await call('get_passage', {id: hits[0].id});
      const url = new URL(String(page.citation_url));
      assert.equal(url.hash, '#page=' + page.pdf_page);
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), doc.sha256);
      assert.equal((await fetch(new URL('/documents/guide-2025.pdf', url))).status, 404);
    }
    for (const query of ['2025년 계정 등록', '27년도 사업 기준', '2027년 앱 설치']) {
      assert.equal((await call('search_guidelines', {query})).status, 'unsupported_year');
    }
    assert.equal((await call('search_guidelines', {query:'2025년과 2026년 비교'})).status, 'needs_clarification');
    for (const id of ['guide-2025-p007','app-2026-p008']) {
      assert.equal((await call('get_passage', {id})).status, 'not_found');
    }
    assert.ok(!JSON.stringify(await call('get_changes')).includes('2025'));
  } finally {
    await client.close();
  }
});

import { guidelines2026 } from '../lib/guidelines-2026';
test('대표 업무 질문의 필수 원문과 보완 화면', () => {
  const source = guidelines2026('http://127.0.0.1');
  const cases = [
    ['검진 결과는 몇 개월 이내 자료를 쓸 수 있나요?', ['guide-2026-p034', 'operations-2026-p050']],
    ['자가관리군과 건강위험군은 어떻게 나누나요?', ['guide-2026-p010']],
    ['보건소 신규 담당자가 계정을 등록할 때 어떤 서류를 첨부하나요?', ['operations-2026-p016']],
    ['참여자가 채움건강에서 사업을 신청하려면 어디를 눌러야 하나요?', ['app-chaeum-2026-p008']],
    ['27주차까지 최종검진을 못 받으면 검진 실적과 참여완료는 각각 어떻게 처리하나요?', ['operations-2026-p050', 'operations-2026-p059']],
  ] as const;
  for (const [query, expected] of cases) {
    const ids = source.search({query}).results.map(r => r.id);
    for (const id of expected) assert.ok(ids.includes(id), query);
  }
  assert.equal(source.passage('app-chaeum-2026-p022')?.next_id, 'app-chaeum-2026-p023');
  assert.match(source.passage('app-chaeum-2026-p023')!.text, /섭취 영양소/);
});
