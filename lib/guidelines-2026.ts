import { changes, documents, passage, search, type Document } from './knowledge';

export const guidelineIds = ['guide-2026', 'operations-2026', 'app-chaeum-2026'] as const;
type GuidelineId = typeof guidelineIds[number];
const ids = new Set<string>(guidelineIds);

export function guidelines2026(origin: string) {
  function document(doc: Document) {
    const app = doc.id === 'app-chaeum-2026';
    return {
      ...doc,
      pdf_url: new URL(doc.pdf_url, origin).href,
      source_url: 'https://www.khepi.or.kr/kps/publish/view?menuId=MENU00890&page_no=B2017003&board_idx=' + (app ? '11359' : '11303'),
      published_month: app ? null : '2026-01',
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
    passage(id: string) {
      const result = passage(id, true);
      if (!result || !ids.has(result.document_id)) return null;
      return { ...result, document: document(result.document), citation_url: new URL(result.citation_url, origin).href };
    },
    search(args: Parameters<typeof search>[0] & { document_id?: GuidelineId }) {
      const allowed = args.document_id ? [args.document_id] : guidelineIds;
      const result = search(args, [], allowed);
      return { ...result, results: result.results.map(r => ({
        ...r, document: document(r.document), citation_url: new URL(r.citation_url, origin).href,
      })) };
    },
  };
}
