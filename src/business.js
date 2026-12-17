export const examples = [
  [
    '베트남 시장 분석',
    'deep',
    '베트남 [제품·서비스] 시장의 규모와 성장률, 지역별 수요, 핵심 고객층을 최신 출처와 함께 분석해 줘.',
  ],
  [
    '경쟁사 분석',
    'deep',
    '베트남 [업종] 경쟁사 3곳의 가격, 고객층, 유통 채널을 출처와 함께 비교하고 차별화 기회를 찾아 줘.',
  ],
  [
    '시장 진출 전략',
    'deep',
    '한국 기업이 베트남에서 [제품·서비스]를 판매할 때 진출 방식별 비용과 위험을 비교하고 첫 90일의 실행 계획을 제시해 줘.',
  ],
  [
    '한·베 비즈니스 번역',
    'quick',
    '다음을 한국어와 베트남어 중 원문과 다른 언어로 번역해 줘. 거래 조건을 유지하고 정중한 비즈니스 문체를 사용해 줘.\n[원문]',
  ],
]
export function privateAnalysis(q) {
  return (
    /(?:첨부|제공|내부|주어진).{0,18}(?:만으로|만\s*사용|자료만|파일만|데이터만)|(?:검색|웹|인터넷)\s*(?:없이|하지\s*마)|외부\s*자료\s*없이|without (?:web )?search|only (?:use )?(?:the )?(?:attached|provided)|chỉ (?:dùng|sử dụng) (?:tệp|dữ liệu|tài liệu)/i.test(
      q,
    ) ||
    /^(?:다음을 한국어와 베트남어|translate\b|dịch\b|번역해)|(?:로|어)\s*번역해\s*줘/i.test(
      q,
    )
  )
}
export function marketResearch(q) {
  // Scope economic indicators to Vietnam unless the user explicitly asks for live data.
  if (
    /베트남|한[·-]?베|việt nam|viet\s*nam|hà nội|호찌민|호치민|하노이/iu.test(
      q,
    ) &&
    /경제성장률|성장률|소비자물가|인플레이션|외국인직접투자|수출액|수입액|교역액|소매판매|산업 동향|소비 트렌드|통계|gdp|cpi|fdi|inflation|trade volume|retail sales|consumer trends|economic outlook|tăng trưởng|lạm phát|thống kê|xuất nhập khẩu|doanh thu bán lẻ/iu.test(
      q,
    )
  )
    return true
  return /시장(?:의)?\s*(?:규모|점유율|동향|진출|분석|조사)|경쟁사|진출 방식|환율|관세율|수출입\s*통계|market (?:size|share|entry|research|analysis)|exchange rates?|competitor analysis|(?:quy mô|phân tích|nghiên cứu|gia nhập) thị trường|thị phần|đối thủ cạnh tranh|tỷ giá|thuế suất/i.test(
    q,
  )
}
