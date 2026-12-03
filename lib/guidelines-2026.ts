import { changes, documents, passage, search, type Document } from './knowledge';

export const guidelineIds = ['guide-2026', 'operations-2026', 'app-chaeum-2026'] as const;
type GuidelineId = typeof guidelineIds[number];
const ids = new Set<string>(guidelineIds);

export function guidelines2026(origin: string) {
  // 색인 관리용 항목(status, lifecycle, approval_*, filename, supersedes 등)은 내보내지 않는다.
  function brief(doc: Document) {
    return { id: doc.id, title: doc.title, kind: doc.kind, year: doc.year, source_url: doc.source_url, review_status: doc.review_status };
  }
  function document(doc: Document) {
    return {
      ...brief(doc),
      year_basis: doc.year_basis,
      publisher: doc.publisher,
      page_count: doc.page_count,
      published_month: doc.id === 'app-chaeum-2026' ? null : '2026-01',
      pdf_url: new URL(doc.pdf_url, origin).href,
      sha256: doc.sha256,
      verified_at: doc.verified_at,
      ...('license' in doc ? { license: doc.license } : {}),
    };
  }
  return {
    documents() {
      const result = documents();
      return { ...result, documents: result.documents.filter(d => ids.has(d.id)).map(document) };
    },
    changes() {
      const result = changes();
      return { ...result, changes: result.changes.filter(c => c.document_id && ids.has(c.document_id)) };
    },
    // 근거 ID는 대소문자·앞뒤 공백을 가리지 않고, 예전 응답의 구획 표시(:s1)가 붙어 와도 쪽 ID로 읽는다.
    passage(id: string) {
      const result = passage(id.normalize('NFKC').trim().toLowerCase().replace(/:s\d+$/, ''));
      if (!result || !ids.has(result.document_id)) return null;
      return { ...result, document: brief(result.document), citation_url: new URL(result.citation_url, origin).href };
    },
    search(args: Parameters<typeof search>[0] & { document_id?: GuidelineId }) {
      const result = search(args, args.document_id ? [args.document_id] : guidelineIds);
      // 문서 전체 정보는 list_documents에 있다. 검색 결과에는 출처 표시에 필요한 문서명만 싣는다.
      return { ...result, results: result.results.map(({ document: doc, ...hit }) => ({
        ...hit, document_title: doc.title, citation_url: new URL(hit.citation_url, origin).href,
      })) };
    },
  };
}
