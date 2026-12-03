// 원문 대조를 마친 업무 주제의 관련 근거 묶음. 같은 쪽의 다른 주제에는 적용하지 않는다.
const topics = [
  // 등록 시 검사 결과와 최종검진 대체 결과는 인정 기간이 다르다.
  { terms: [/검진결과|검사결과/, /개월|유효기간/, /이내|인정|유효|쓸|활용|대체|언제까지/], pages: ['guide-2026-p034', 'operations-2026-p050'] },
  { terms: [/자가관리군/, /건강위험군/, /구분|나누|분류|기준|차이/], pages: ['guide-2026-p010'] },
  { terms: [/채움건강|앱/, /(?:사업|서비스|참여)[을를]?신청/], pages: ['app-chaeum-2026-p008'] },
  { terms: [/최종검진|최종건강검진/, /27주|참여완료/, /실적|설문|참여완료|중도탈락/], pages: ['operations-2026-p050', 'operations-2026-p059'] },
];
export function relatedPages2026(query: string) {
  const normalized = query.replace(/\s+/g, '');
  return topics.filter(t => t.terms.every(pattern => pattern.test(normalized))).flatMap(t => t.pages);
}
