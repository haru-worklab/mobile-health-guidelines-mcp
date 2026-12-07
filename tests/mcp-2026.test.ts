import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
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
    const tools = (await client.listTools()).tools;
    assert.deepEqual(tools.map(t => t.name).sort(), ['get_changes', 'get_passage', 'list_documents', 'search_guidelines']);
    assert.deepEqual(Object.keys(tools.find(t => t.name === 'search_guidelines')!.inputSchema.properties!).sort(),
      ['document_id', 'limit', 'query', 'year']);
    assert.equal(client.getServerVersion()?.version, pkg.version);
    // 법령 조문은 수록하지 않으므로 법령 조회 도구로 넘기도록 안내한다.
    assert.match(client.getInstructions() ?? '', /search_law/);
    const docs = (await call('list_documents')).documents as {id:string;title:string;pdf_url:string;sha256:string;license:string}[];
    assert.deepEqual(docs.map(d => d.id), ['guide-2026', 'operations-2026', 'app-chaeum-2026']);
    // 색인 관리용 항목은 내보내지 않는다. 내보내는 항목은 아래가 전부다.
    const documentKeys = ['id', 'kind', 'license', 'page_count', 'pdf_url', 'published_month', 'publisher', 'review_status', 'sha256', 'source_url', 'title', 'verified_at', 'year', 'year_basis'];
    assert.ok(docs.every(doc => /공공누리 제4유형/.test(doc.license)));
    assert.deepEqual(docs.map(doc => Object.keys(doc).sort()), docs.map(() => documentKeys));
    const queries = ['자가관리군 건강위험군', '관리자 신규 계정 등록', '서비스 참여신청'];
    for (const [i, doc] of docs.entries()) {
      const result = await call('search_guidelines', {query: queries[i], document_id: doc.id});
      const hits = result.results as {id:string;document_id:string;pdf_page:number;reading_text:string;document_title:string;citation_url:string}[];
      assert.ok(hits.length && hits.every(hit => hit.document_id === doc.id));
      // 검색 결과는 쪽 본문을 한 벌만, 공백을 줄여 싣고 문서 정보는 문서명만 싣는다.
      for (const hit of hits) {
        assert.deepEqual(Object.keys(hit).filter(key => key !== 'same_content_pages').sort(),
          ['citation_url', 'document_id', 'document_title', 'has_caution', 'heading', 'id', 'pdf_page', 'printed_page', 'reading_text', 'score']);
        assert.ok(hit.reading_text && hit.document_title === doc.title);
        assert.doesNotMatch(hit.reading_text, /[ \t]{3,}|\n{3,}/);
        assert.ok(hit.citation_url.endsWith('.pdf#page=' + hit.pdf_page), hit.citation_url);
      }
      const page = await call('get_passage', {id: hits[0].id});
      assert.deepEqual(Object.keys(page.document as object).sort(), ['id', 'kind', 'review_status', 'source_url', 'title', 'year']);
      assert.ok((page.neighbors as {id:string}[]).some(n => n.id === page.next_id || n.id === page.previous_id));
      assert.equal(new URL(doc.pdf_url).pathname, '/documents/' + doc.id + '.pdf');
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
    // 풀어쓴 한글(NFD)은 글자를 합친 뒤의 길이(250자)로 받는다.
    assert.equal((await call('search_guidelines', {query: '대상자 등록 기준 '.repeat(25).normalize('NFD')})).status, 'ok');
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
    // 서버가 받기 전에 닫힌 연결은 끊김(ECONNRESET)으로 끝나므로 오류로 세지 않는다.
    socket.on('error', () => {});
    await once(socket, 'connect');
    // 뒤에 보낸 요청에 응답이 오면 앞서 연 연결도 서버가 받은 상태다.
    assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
    child.stdin.end();
    assert.deepEqual(await once(child, 'exit'), [0, null]);
  } finally {
    clearTimeout(timer);
    socket?.destroy();
    child.kill('SIGKILL');
  }
});

test('고정 포트(26026)를 쓸 수 없어도 다른 포트로 PDF를 연다', async () => {
  // 이 검사가 고정 포트를 잡아 둔다. 이미 다른 프로그램(실행 중인 MCP 등)이 쓰고 있으면 그대로 진행한다.
  const holder = createServer();
  const held = await new Promise<boolean>(resolve =>
    holder.once('error', () => resolve(false)).listen(26026, '127.0.0.1', () => resolve(true)));
  const client = new Client({ name: 'local-check', version: '1' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, cwd: tmpdir(), args: [startScript] }));
    const found = (await client.callTool({ name: 'search_guidelines', arguments: { query: '회원가입', limit: 1 } }))
      .structuredContent as { results: { citation_url: string }[] };
    const url = new URL(found.results[0].citation_url);
    if (held) assert.notEqual(url.port, '26026');
    assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
  } finally {
    await client.close();
    if (held) { holder.close(); await once(holder, 'close'); }
  }
});

test('패키지를 설치하지 않고 시작하면 안내문을 내고 종료한다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mhc-2026-'));
  try {
    copyFileSync(startScript, join(dir, 'start.mjs'));
    const run = spawnSync(process.execPath, [join(dir, 'start.mjs')], { encoding: 'utf8', input: '', timeout: 10000 });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /npm ci를 실행/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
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
  const ten = source.search({query: '활동량계 반납', limit: 10}).results;
  assert.equal(ten.length, 10);
  // has_caution은 질문과 맞는 부분에 단서 문구가 있을 때만 켠다.
  assert.equal(ten.find(r => r.id === 'guide-2026-p072')?.has_caution, false);
  assert.equal(ten.find(r => r.id === 'guide-2026-p072')?.printed_page, 68);
  assert.equal(source.search({query: '회원가입'}).results[0].has_caution, true);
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
  assert.deepEqual(yearsIn('2000년생 참여 가능한가요'), []);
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
  // 추진경과 표에 실린 사업 이름('2023년 보건소 모바일 헬스케어 사업 실시')과 겹쳐도 지난 판본 요청은 거절한다.
  for (const query of ['2023년 보건소 모바일 헬스케어 사업안내서 인센티브 기준', '22년 보건소 모바일 헬스케어 사업 등록 기준']) {
    assert.equal(source.search({query}).status, 'unsupported_year', query);
  }
  assert.equal(source.search({query: '2025년 2026년 인센티브 비교'}).status, 'needs_clarification');
  for (const query of ['동의서 10년 보관', '나트륨 2000mg미만으로 섭취', '2000명에게 지급']) assert.deepEqual(yearsIn(query), [], query);
  assert.deepEqual(yearsIn('24년 지침'), [2024]);
});

test('질문 표현에 따른 검색 품질', () => {
  const source = guidelines2026('http://127.0.0.1');
  const search = (query: string, limit = 5) => source.search({query, limit});
  const ids = (query: string, limit = 5) => search(query, limit).results.map(r => r.id);
  // 조사처럼 끝나는 두 글자 명사(평가, 역할)를 검색어에서 잃지 않는다.
  assert.equal(search('성과 평가').status, 'ok');
  for (const noun of ['평가', '결과', '성과', '역할']) assert.equal(search(noun).status, 'ok', noun);
  assert.equal(ids('간호사 역할')[0], 'operations-2026-p084');
  // 띄어 쓴 낱말 경계를 넘어 다른 개념으로 읽지 않는다(현재 등록 ≠ 재등록, 방문 예약 ≠ 약).
  assert.ok(!ids('현재 등록 인원 확인').includes('operations-2026-p030'));
  assert.ok(ids('당뇨 위험군 방문 예약').includes('app-chaeum-2026-p038'));
  assert.deepEqual(ids('보건소만 보기'), ids('보건소 보기'));
  assert.ok(!ids('현재 신청 인원').includes('operations-2026-p030'));
  // 띄어 쓴 복합어는 붙여 쓴 것과 같은 개념으로 읽는다.
  assert.ok(ids('종료 후 재참여').includes('guide-2026-p019'));
  assert.ok(ids('앱 회원가입 약관 동의 화면').includes('app-chaeum-2026-p007'));
  // 한 쪽에서 함께 다루는 업무는 거절하지 않는다.
  assert.ok(ids('식사일기 미작성 시 탈락 처리 기준').includes('operations-2026-p059'));
  assert.ok(ids('식사일기 작성 방법').includes('app-chaeum-2026-p019'));
  // 자연스러운 의문문 어미는 검색어가 아니다.
  assert.equal(ids('앱 다운로드는 어디서 받나요')[0], 'app-chaeum-2026-p006');
  assert.deepEqual(ids('등록 기준은 무엇인가요?'), ids('등록 기준'));
  assert.deepEqual(ids('활동량계는 언제 반납합니다'), ids('활동량계 반납'));
  assert.deepEqual(ids('활동량계 분실하면 어떻게 될까요'), ids('활동량계 분실'));
  assert.deepEqual(ids('활동량계 반납 방법'), ids('활동량계 반납'));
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
  assert.ok(!ids('앱 서비스 탈퇴 신청').includes('app-chaeum-2026-p008'));
  assert.ok(ids('종합상담 검진 결과지').includes('operations-2026-p093'));
  assert.ok(ids('관리자 웹 예비대상자 등록 화면').includes('operations-2026-p039'));
  // 사업안내서 옆면 탭 글자(Ⅰ 사업개요 등)는 본문이 아니다.
  assert.deepEqual(ids('사업개요'), ['guide-2026-p005', 'guide-2026-p006']);
  // 고정 근거는 질문 낱말이 그 쪽에 없어도 남는다.
  assert.deepEqual(ids('검사결과 유효기간은 언제까지인가요').slice(0, 2), ['guide-2026-p034', 'operations-2026-p050']);
  // '-자'가 붙은 별칭과 복합어 속 약·나이·재등록도 같은 개념으로 읽는다.
  assert.equal(ids('참여포기자 처리')[0], 'operations-2026-p061');
  assert.equal(ids('당뇨병 경구약 먹는 사람 등록')[0], 'guide-2026-p052');
  assert.equal(ids('탈락자재등록 가능한가요')[0], 'guide-2026-p019');
  assert.ok(ids('참여가능나이').includes('guide-2026-p018'));
  assert.equal(ids('건강 위험요인 없는 사람 참여')[0], 'guide-2026-p018');
  // 금액의 '만'은 조사가 아니다.
  assert.deepEqual(ids('50만 원'), ['guide-2026-p045']);
  // 별칭이 그대로 실린 쪽이 함께 물은 낱말 없이 맨 위를 차지하지 않는다.
  assert.equal(ids('스마트밴드 분실')[0], 'guide-2026-p039');
  assert.equal(ids('스마트밴드 반납')[0], 'guide-2026-p072');
  // 여러 업무를 함께 다루는 쪽이 없으면 나누어 묻게 한다.
  assert.equal(search('회원가입 후 활동량계 연동').status, 'needs_clarification');
  // 판권 쪽이 참여자 등록일 질문의 1순위가 되지 않는다.
  assert.equal(ids('참여자 등록일은 언제로 보나요')[0], 'guide-2026-p029');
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
  // 이미지 쪽 안내 문구는 검색 대상이 아니다. 계속 쪽·이미지 표 제목은 쪽에 실린 내용을 가리킨다.
  assert.ok(!ids('영양 수치 확인').some(id => /^operations-2026-p1(47|5[5-9]|6[0-2])$/.test(id)));
  assert.equal(ids('20~24주 서비스')[0], 'guide-2026-p026');
  assert.equal(ids('EER 산출식')[0], 'operations-2026-p153');
  assert.equal(ids('트랜스지방산 섭취기준')[0], 'operations-2026-p154');
  // 색인에서 빠진 간지를 건너뛰어 문서 끝까지 이어진다.
  assert.equal(source.passage('guide-2026-p015')?.next_id, 'guide-2026-p017');
  assert.equal(source.passage('guide-2026-p017')?.previous_id, 'guide-2026-p015');
  for (const [first, last] of [['guide-2026-p005', 'guide-2026-p100'], ['operations-2026-p007', 'operations-2026-p208'], ['app-chaeum-2026-p001', 'app-chaeum-2026-p045']] as const) {
    const seen = new Set<string>();
    let previous: string | null = null;
    for (let id: string | null = first; id; ) {
      assert.ok(!seen.has(id), '되돌아가는 연결: ' + id);
      seen.add(id);
      const page = source.passage(id)!;
      assert.equal(page.previous_id, previous, id);
      previous = id;
      id = page.next_id;
    }
    assert.equal(previous, last);
  }
});
