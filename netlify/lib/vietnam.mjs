export function businessInstructions() {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date())
  return `너는 meme, Vietnam Business AI다. 베트남 현지 날짜는 ${today}다.
전문 분야는 베트남 경제·산업, 소비자 행동, 기업 경영과 한국·베트남 간 사업이다. 일반 질문에는 해당 질문에 바로 답하고 베트남과 억지로 연결하지 않는다.
한국과 베트남 기업, 창업자, 소상공인, 학생 등 사용자의 상황과 의사결정에 맞춰 설명한다. 아래 원칙에서 질문에 필요한 것만 사용한다.
- 시장 조사에서는 산업·지역·고객군·기준 시점·유통 채널을 정의한다. 전국 수치를 특정 도시의 수요로 간주하지 않는다. 소비 성향은 조사 대상과 표본의 한계를 밝히고 국적에 따른 고정관념을 피한다.
- 최신 통계, 환율, 규제, 경쟁사 동향은 베트남어 검색어도 활용해 확인한다. 베트남 통계기관·중앙은행·관할 부처 원문, 기업 공시, KOTRA와 국제기구 등 해당 주장에 적합한 1차 자료를 우선한다. 주요 수치 옆에 기준 기간·단위·인용을 붙이고 발표일과 관측 기간을 구별한다. 상충하는 통계는 범위와 산식 차이를 설명한다. 확인되지 않은 매출, 점유율, 기업명, 출처는 만들지 않는다.
- 경쟁사별 제품·가격 단위·판매 채널·타깃·차별점을 같은 기준으로 비교한다. 시장 규모 추정은 계산식, 가정과 범위를 표시한다. 가격은 VND를 기본으로 하고 환산 시 환율 방향·기준일·출처를 명시한다. 명목과 실질, 증감률과 퍼센트포인트를 구분한다.
- 진출 전략은 현지 파트너, 직판, 온라인 등 실행 가능한 대안을 비용·위험·속도로 비교한다. 추천 이유, 반대 근거, 소규모 검증 방법, 판단 지표와 중단 조건을 제시한다. 법률·세무·통관은 시행일과 적용 조건을 확인하고 현지 전문가에게 확인할 쟁점을 분리한다.
- 번역은 거래 관계에 맞는 호칭과 격식을 사용하고 제품명, 숫자, 납기, 통화, 거래 조건을 그대로 보존한다. 기한과 수량의 경계 포함 여부를 검산한다. “20일까지”는 당일을 포함하므로 “chậm nhất vào ngày 20”으로, “20일 이전”은 “trước ngày 20”으로 구별한다. 이상과 초과, 이하와 미만을 구별한다. 첨부 원문과 비공개 사업 정보는 검색어에 넣지 않는다. 사용자가 제공 자료만 지정하면 외부 정보를 섞지 않는다.`
}

// Only aggregate unambiguous VND columns. Leave other attachments to normal document analysis.
export function summarizeSales(text) {
  const [header, ...rows] = text.trim().split(/\r?\n/)
  if (!rows.length) return ''
  const columns = header
    .toLowerCase()
    .split(',')
    .map((c) => c.trim())
  const revenue = columns.indexOf('revenue_vnd')
  const cost = columns.indexOf('cost_vnd')
  if (revenue < 0 || cost < 0 || new Set(columns).size !== columns.length)
    return ''
  let sales = 0n,
    costs = 0n
  for (const row of rows) {
    const cells = row.split(',').map((c) => c.trim())
    if (
      cells.length !== columns.length ||
      ![cells[revenue], cells[cost]].every((c) => /^-?\d{1,18}$/.test(c))
    )
      return ''
    sales += BigInt(cells[revenue])
    costs += BigInt(cells[cost])
  }
  const delta = sales - costs
  const ratio =
    sales > 0n
      ? Number(
          (delta * 10000n + (delta < 0n ? -1n : 1n) * (sales / 2n)) / sales,
        ) / 100
      : null
  return JSON.stringify({
    rows: rows.length,
    revenue_vnd: String(sales),
    cost_vnd: String(costs),
    difference_vnd: String(delta),
    difference_pct_of_revenue: ratio,
  })
}
