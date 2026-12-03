# 2026년 보건소 모바일 헬스케어 지침검색 MCP

업무용 AI에서 사업안내서, 운영매뉴얼, 채움건강 신규 앱 사용 매뉴얼의 원문을 검색합니다. 결과에는 문서명, 책자 쪽수(확인된 경우), PDF 쪽수와 해당 쪽을 여는 링크가 포함됩니다. 각자 PC에서 실행하며 공용 서버나 API 키가 필요하지 않습니다.

## 설치

1. Node.js 22.13 이상과 MCP를 지원하는 클라이언트를 준비합니다. 아래 등록 예시는 Codex CLI 기준입니다.
2. [최신 릴리스](https://github.com/haru-worklab/mobile-health-guidelines-mcp/releases/latest)에서 배포 ZIP을 받아 계속 사용할 폴더에 풉니다.
3. 터미널에서 압축을 푼 폴더(package.json이 있는 위치)로 이동한 뒤 아래 명령을 실행합니다. 최초 설치 시 npm 패키지를 내려받습니다.

```sh
npm ci
npm test
```

macOS 또는 Linux에서는 같은 폴더에서 다음 명령으로 등록합니다.

```sh
codex mcp add mhc-2026 -- "$(node -p process.execPath)" "$PWD/start.mjs"
```

Windows PowerShell에서는 다음과 같이 등록합니다.

```powershell
codex mcp add mhc-2026 -- (Get-Command node).Source (Resolve-Path .\start.mjs).Path
```

Claude Code에서는 같은 폴더에서 다음 명령으로 등록합니다.

```sh
claude mcp add --scope user mhc-2026 -- "$(node -p process.execPath)" "$PWD/start.mjs"
```

JSON 설정 파일을 쓰는 클라이언트(Claude Desktop, Cursor 등)는 같은 폴더에서 아래 명령을 실행합니다. 설정 파일이 없거나 비어 있으면 출력 전체를 그대로 저장합니다. 이미 `mcpServers` 항목이 있으면 출력에서 `"mhc-2026": { ... }` 부분만 기존 `mcpServers`의 중괄호 안에 추가합니다(다른 항목과는 쉼표로 구분). 경로를 직접 고쳐 쓰지 마세요.

```sh
node -p "JSON.stringify({mcpServers:{'mhc-2026':{command:process.execPath,args:[path.resolve('start.mjs')]}}},null,2)"
```

그 밖의 로컬 MCP 클라이언트에서는 전송 방식을 stdio로, 실행 명령을 Node 실행 파일의 절대 경로로, 인자를 start.mjs의 절대 경로로 지정합니다.

## 업데이트와 삭제

새 ZIP을 기존 폴더와 같은 위치에 풀고 `npm ci`, `npm test`를 다시 실행합니다. 폴더 위치가 같으면 다시 등록할 필요가 없습니다. 폴더를 옮겼다면 클라이언트에서 mhc-2026 등록을 지운 뒤 다시 등록합니다. 더 쓰지 않으려면 등록을 지우고 폴더를 삭제합니다.

## 사용

새 로컬 대화에서 “mhc-2026으로 채움건강 앱에서 사업 참여를 신청하는 순서를 찾아줘. 원문 PDF 링크도 보여줘”라고 입력합니다. 앱 매뉴얼 8쪽을 열어 화면 순서를 확인할 수 있습니다. PDF 링크는 해당 MCP가 실행 중인 PC에서만 열리는 로컬 주소(127.0.0.1)입니다. 세션이 끝나면 새 세션에서 링크를 다시 받으세요.

질문에는 한 번에 한 가지 업무만 적는 편이 정확합니다. "2000 kcal", "10년 이상" 같은 수량·기간은 그대로 적어도 됩니다. 다만 "2025년 기준"처럼 다른 연도의 지침을 묻는 질문은 답하지 않습니다.

| 도구 | 기능 |
|---|---|
| `list_documents` | 2026년 기준 문서 3종과 판본 확인 |
| `search_guidelines` | 한국어 질문 검색. 선택 입력: `document_id`(한 권 안에서 검색), `limit`(결과 수 1~10, 기본 5), `year`(2026만 지원. 2026년 지침에 인용된 다른 연도 내용을 찾을 때 2026으로 지정) |
| `get_passage` | 근거 ID로 한 쪽 전체와 앞뒤 쪽 조회. ID의 쪽 번호는 PDF 쪽수 기준 |
| `get_changes` | 등록된 판본 교체 기록 조회 |

## 원문 출처와 이용조건

- 2026년 보건소 모바일 헬스케어 사업안내서(100쪽), 운영매뉴얼(208쪽). 2026년 1월 발행, 한국건강증진개발원. [발간기관 게시물과 원문](https://www.khepi.or.kr/kps/publish/view?menuId=MENU00890&page_no=B2017003&board_idx=11303) 두 PDF 표지에 표시된 공공누리 제4유형(출처표시, 상업적 이용금지, 변경금지)이 적용됩니다. · [공공누리 제4유형](https://www.kogl.or.kr/info/licenseType4.do)
- 채움건강 신규 앱 사용 매뉴얼(48쪽). 한국건강증진개발원 디지털사업부 게시. 공식 게시물에 표시된 공공누리 제4유형(출처표시, 상업적 이용금지, 변경금지)이 적용됩니다. [발간기관 게시물과 원문](https://www.khepi.or.kr/kps/publish/view?menuId=MENU00890&page_no=B2017003&board_idx=11359) · [공공누리 제4유형](https://www.kogl.or.kr/info/licenseType4.do)

PDF는 원본 형태로 제공합니다. 문서와 문서에서 추출한 내용은 각 원자료의 이용조건을 따릅니다. 제3자 소프트웨어는 각 패키지의 라이선스를 따릅니다. 사용자는 이 배포본의 코드를 설치하고 로컬에서 실행할 수 있습니다.

## 검증 범위

2026년판만 검색합니다. 그림이나 표가 있는 쪽은 PDF 원문에서 세부 조건을 확인하세요. 표가 이미지로만 실린 쪽(운영매뉴얼의 영양소 섭취기준 표, 식사조사지 등)은 제목으로만 찾을 수 있고 수치는 PDF에서 확인해야 합니다. 검색어에 개인정보를 입력하지 마세요. 연락처·주민등록번호·이메일 형식이 들어 있으면 검색을 거절합니다. 수록 원문 3종의 SHA-256, 검색에서 상세 조회와 PDF 열기까지의 연결, 대표 질문의 근거 쪽, 숫자와 연도의 구분, 개인정보 거절, 세션 종료 시 프로그램 종료를 자동 검사합니다. 업무 담당자의 독립 문항 평가는 진행 전입니다.
