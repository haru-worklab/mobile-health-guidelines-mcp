import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { guidelines2026 } from '../lib/guidelines-2026';
import { InputError, yearsIn } from '../lib/knowledge';
import pkg from '../package.json' with { type: 'json' };

const startScript = fileURLToPath(new URL('../start.mjs', import.meta.url));

test('2026 전용 stdio 검색과 PDF 원문 대조', async () => {
  const client = new Client({ name: 'local-check', version: '1' });
  const transport = new StdioClientTransport({ command: process.execPath, cwd: tmpdir(), args: [startScript] });
  const call = async (name: string, args = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent as Record<string, unknown>;
  try {
    await client.connect(transport);
    assert.deepEqual((await client.listTools()).tools.map(t => t.name).sort(),
      ['get_changes', 'get_passage', 'list_documents', 'search_guidelines']);
    assert.equal(client.getServerVersion()?.version, pkg.version);
    const docs = (await call('list_documents')).documents as {id:string;sha256:string}[];
    assert.deepEqual(docs.map(d => d.id), ['guide-2026', 'operations-2026', 'app-chaeum-2026']);
    // 색인 관리용 항목은 내보내지 않는다.
    for (const key of ['status', 'lifecycle', 'approval_status', 'filename', 'supersedes', 'published_date']) {
      assert.ok(docs.every(doc => !(key in doc)), key);
    }
    const queries = ['자가관리군 건강위험군', '관리자 신규 계정 등록', '서비스 참여신청'];
    for (const [i, doc] of docs.entries()) {
      const result = await call('search_guidelines', {query: queries[i], document_id: doc.id});
      const hits = result.results as {id:string;document_id:string;reading_text:string;document_title:string}[];
      assert.ok(hits.length && hits.every(hit => hit.document_id === doc.id));
      // 검색 결과는 쪽 본문을 한 벌만 싣는다.
      assert.ok(hits.every(hit => hit.reading_text && hit.document_title && !('text' in hit) && !('matched_sections' in hit)));
      const page = await call('get_passage', {id: hits[0].id});
      const url = new URL(String(page.citation_url));
      assert.equal(url.hash, '#page=' + page.pdf_page);
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), doc.sha256);
      const head = await fetch(url, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-type'), 'application/pdf');
      assert.equal((await fetch(new URL('/documents/guide-2025.pdf', url))).status, 404);
    }
    for (const query of ['2025년 계정 등록', '27년도 사업 기준', '2027년 앱 설치']) {
      assert.equal((await call('search_guidelines', {query})).status, 'unsupported_year');
    }
    assert.equal((await call('search_guidelines', {query: '계정 등록', year: 2025})).status, 'unsupported_year');
    assert.equal((await call('search_guidelines', {query:'2025년과 2026년 비교'})).status, 'needs_clarification');
    for (const id of ['guide-2025-p007','app-2026-p008']) {
      assert.equal((await call('get_passage', {id})).status, 'not_found');
    }
    // 대소문자·공백·예전 구획 표시가 붙은 ID도 같은 쪽으로 읽는다.
    for (const id of [' GUIDE-2026-P034 ', 'guide-2026-p034:s1']) {
      assert.equal((await call('get_passage', {id})).id, 'guide-2026-p034');
    }
    assert.ok(!JSON.stringify(await call('get_changes')).includes('2025'));
    for (const [name, args, status] of [
      ['search_guidelines', {query: '010-1234-5678 등록'}, 'personal_data'],
      ['get_passage', {id: 'guide-2025-p007'}, 'not_found'],
    ] as const) {
      const refused = await client.callTool({ name, arguments: args });
      assert.equal(refused.isError, true, name);
      assert.equal((refused.structuredContent as {status: string}).status, status);
    }
  } finally {
    await client.close();
  }
});

test('클라이언트가 stdin을 닫으면 PDF 연결이 남아 있어도 서버가 종료된다', async () => {
  const child = spawn(process.execPath, [startScript], { cwd: tmpdir(), stdio: ['pipe', 'pipe', 'inherit'] });
  const timer = setTimeout(() => child.kill('SIGKILL'), 10000);
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const request = async (id: number, method: string, params: object) => {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    for (;;) {
      const { value, done } = await lines.next();
      assert.ok(!done, '서버가 응답 전에 종료됨');
      const message = JSON.parse(value);
      if (message.id === id) return message.result;
    }
  };
  let socket;
  try {
    await request(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'local-check', version: '1' } });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const found = await request(2, 'tools/call', { name: 'search_guidelines', arguments: { query: '회원가입', limit: 1 } });
    const url = new URL(found.structuredContent.results[0].citation_url);
    // 브라우저가 미리 열어 둔 채 요청을 보내지 않은 연결을 흉내 낸다.
    socket = connect(Number(url.port), url.hostname);
    await once(socket, 'connect');
    child.stdin.end();
    assert.deepEqual(await once(child, 'exit'), [0, null]);
  } finally {
    clearTimeout(timer);
    socket?.destroy();
    child.kill('SIGKILL');
  }
});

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
    // macOS에서 붙여 넣은 풀어쓴 한글(NFD)도 같은 결과여야 한다.
    for (const form of ['NFC', 'NFD'] as const) {
      const ids = source.search({query: query.normalize(form)}).results.map(r => r.id);
      for (const id of expected) assert.ok(ids.includes(id), `${form} ${query}`);
    }
  }
  assert.equal(source.passage('app-chaeum-2026-p022')?.next_id, 'app-chaeum-2026-p023');
  assert.match(source.passage('app-chaeum-2026-p023')!.text, /섭취 영양소/);
});

test('입력 보호와 선택 입력', () => {
  const source = guidelines2026('http://127.0.0.1');
  const ids = (args: Parameters<typeof source.search>[0]) => source.search(args).results.map(r => r.id);
  for (const query of [
    '010-1234-5678 대상자 등록', '010.1234.5678 대상자 탈락', '０１０－１２３４－５６７８ 문의', '+82 10-1234-5678 문의',
    '900101-1234567 등록 기준', '900101-5234567 등록 기준', 'hong@example.com 계정 등록',
  ]) {
    assert.throws(() => source.search({query}), (e: unknown) => e instanceof InputError && e.code === 'personal_data', query);
  }
  // 지침에 흔한 숫자 표현은 개인정보로 보지 않는다.
  for (const query of ['혈압 130/85 혈당 100 기준', '등록기간 2026.01.15.~2026.12.31.', '보건소 대표번호 1577-1000']) {
    assert.doesNotThrow(() => source.search({query}), query);
  }
  assert.equal(source.search({query: '비트코인 대상자 등록 기준'}).status, 'no_evidence');
  assert.equal(source.search({query: '회원가입 방법과 탈락 처리 방법'}).status, 'needs_clarification');
  assert.equal(ids({query: '대상자 등록 기준', limit: 2}).length, 2);
  assert.ok(ids({query: '활동량계 반납', limit: 10}).includes('guide-2026-p072'));
  assert.ok(ids({query: '앱에서 섭취 영양소 보는 화면'}).includes('app-chaeum-2026-p023'));
});

test('숫자와 연도 구분', () => {
  const source = guidelines2026('http://127.0.0.1');
  // 수량·기간·출생연도는 연도 요청이 아니다.
  for (const query of [
    '하루 2000 kcal 섭취 기준', '하루 2000보 걷기 목표', '목표인원 2050명', '예산 2000만원 집행',
    '흡연 10년 이상 대상자 등록', '30년 흡연자 등록', '20년간 흡연', '경력 15년 간호사 채용', '65년생 참여 가능한가요',
  ]) {
    assert.deepEqual(yearsIn(query), [], query);
    assert.notEqual(source.search({query}).status, 'unsupported_year', query);
  }
  assert.deepEqual(yearsIn('2026년 하루 2000 kcal 섭취 기준'), [2026]);
  assert.deepEqual(yearsIn('27년도 사업 기준'), [2027]);
  assert.deepEqual(yearsIn('2025 지침 대상자'), [2025]);
  // 2026년판 본문이 인용하는 다른 연도는 그대로 검색한다.
  assert.equal(source.search({query: '2025 한국인 영양소 섭취기준'}).status, 'ok');
  assert.ok(source.search({query: '2025년 3월 29일 이전 중도 탈락한 사람 재등록'}).results.some(r => r.id === 'operations-2026-p030'));
  // year를 2026으로 지정하면 질문 속 다른 연도는 검색어로만 쓰고, 그 사실을 알린다.
  const pinned = source.search({query: '2025년 참여자 재등록 가능 시점', year: 2026});
  assert.equal(pinned.status, 'ok');
  assert.match(pinned.message, /2025년은 검색어로만/);
  assert.equal(source.search({query: '2025년 참여자 재등록 가능 시점'}).status, 'unsupported_year');
});

test('질문 표현에 따른 검색 품질', () => {
  const source = guidelines2026('http://127.0.0.1');
  const search = (query: string, limit = 5) => source.search({query, limit});
  const ids = (query: string, limit = 5) => search(query, limit).results.map(r => r.id);
  // 조사처럼 끝나는 두 글자 명사(평가, 역할)를 검색어에서 잃지 않는다.
  assert.equal(search('성과 평가').status, 'ok');
  assert.equal(ids('간호사 역할')[0], 'operations-2026-p084');
  // 띄어 쓴 낱말 경계를 넘어 다른 개념으로 읽지 않는다(현재 등록 ≠ 재등록, 방문 예약 ≠ 약).
  assert.ok(!ids('현재 등록 인원 확인').includes('operations-2026-p030'));
  assert.ok(ids('당뇨 위험군 방문 예약').includes('app-chaeum-2026-p038'));
  // 한 쪽에서 함께 다루는 업무는 거절하지 않는다.
  assert.ok(ids('식사일기 미작성 시 탈락 처리 기준').includes('operations-2026-p059'));
  assert.ok(ids('식사일기 작성 방법').includes('app-chaeum-2026-p019'));
  // 자연스러운 의문문 어미는 검색어가 아니다.
  assert.equal(ids('앱 다운로드는 어디서 받나요')[0], 'app-chaeum-2026-p006');
  assert.deepEqual(ids('등록 기준은 무엇인가요?'), ids('등록 기준'));
  // 문서 이름을 덧붙여도 근거 없는 질문이 근거 있는 것처럼 바뀌지 않는다.
  for (const query of ['주차요금', '운영매뉴얼 주차요금', '사업안내서에서 주차요금 규정 찾아줘']) {
    assert.equal(search(query).status, 'no_evidence', query);
  }
  // 질문에 쓴 표현이 원문에 그대로 있으면 그 쪽을 찾는다.
  assert.ok(ids('스마트밴드 참여 가능').includes('guide-2026-p038'));
  assert.ok(ids('서비스 중단 의사 표명').includes('operations-2026-p058'));
  assert.ok(ids('마지막 검진 27주 실적 참여완료').includes('operations-2026-p059'));
  // 넓게 걸리던 고정 근거가 다른 질문의 1순위를 차지하지 않는다.
  assert.equal(ids('혈액검사결과 입력 화면 6개월')[0], 'operations-2026-p088');
  // 직군별 장에 되풀이되는 같은 쪽은 한 건으로 묶는다.
  const flow = search('목표상담 결과지 제공').results;
  assert.equal(flow[0].id, 'operations-2026-p083');
  assert.deepEqual([...flow[0].same_content_pages!].sort(),
    ['operations-2026-p013', 'operations-2026-p027', 'operations-2026-p121', 'operations-2026-p177']);
  assert.equal(new Set(flow.map(r => r.id)).size, flow.length);
});

test('이미지 전용 쪽과 앞뒤 쪽 연결', () => {
  const source = guidelines2026('http://127.0.0.1');
  const ids = (query: string) => source.search({query}).results.map(r => r.id);
  assert.equal(ids('지용성 비타민 섭취기준')[0], 'operations-2026-p158');
  assert.ok(ids('식사조사지').includes('operations-2026-p147'));
  assert.ok(ids('셀레늄 섭취기준').includes('operations-2026-p163'));
  assert.equal(source.search({query: 'note'}).status, 'no_evidence');
  // 색인에서 빠진 간지를 건너뛰어 문서 끝까지 이어진다.
  assert.equal(source.passage('guide-2026-p015')?.next_id, 'guide-2026-p017');
  assert.equal(source.passage('guide-2026-p017')?.previous_id, 'guide-2026-p015');
  for (const [first, pages] of [['guide-2026-p005', 79], ['operations-2026-p007', 192], ['app-chaeum-2026-p001', 44]] as const) {
    let count = 0;
    for (let id: string | null = first; id; id = source.passage(id)!.next_id) count++;
    assert.equal(count, pages, first);
  }
});
