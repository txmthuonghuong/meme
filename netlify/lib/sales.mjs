// Strict single-line CSV records. Reject ambiguous rows instead of silently dropping them.
function fields(line) {
  const cells = []
  const field = /(?:[ \t]*"((?:[^"]|"")*)"[ \t]*|([^",]*))(,|$)/y
  while (true) {
    const match = field.exec(line)
    if (!match) return null
    cells.push(
      (match[1]?.replaceAll('""', '"') ?? match[2]).trim().normalize('NFC'),
    )
    if (!match[3]) return cells
  }
}

function empty() {
  return { rows: 0, sales: 0n, cost: 0n }
}
function add(total, sales, cost) {
  total.rows++
  total.sales += sales
  total.cost += cost
}
function percent(amount, base) {
  if (base <= 0n) return null
  const scaled =
    (amount * 10000n + (amount < 0n ? -1n : 1n) * (base / 2n)) / base
  if (
    scaled > BigInt(Number.MAX_SAFE_INTEGER) ||
    scaled < BigInt(Number.MIN_SAFE_INTEGER)
  )
    return (
      (scaled < 0n ? '-' : '') +
      String(scaled < 0n ? -scaled : scaled).replace(/(\d{2})$/, '.$1')
    )
  return Number(scaled) / 100
}
function metrics({ rows, sales, cost }) {
  const delta = sales - cost
  return {
    rows,
    revenue_vnd: String(sales),
    cost_vnd: String(cost),
    difference_vnd: String(delta),
    difference_pct_of_revenue: percent(delta, sales),
  }
}
function consecutive(a, b) {
  const index = (s) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5))
  return index(b) - index(a) === 1
}
const summaryLabel =
  /^(?:합계|총계|소계|총합|total|subtotal|grand total|tổng|tổng cộng|tổng số|cộng)$/iu
export function salesReport(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const columns = fields(header)?.map((c) => c.toLowerCase())
  if (!columns?.includes('revenue_vnd') || !columns.includes('cost_vnd'))
    return null
  if (
    !lines.length ||
    columns.includes('') ||
    new Set(columns).size !== columns.length
  )
    return {
      warning: '헤더가 중복되거나 데이터가 없어 자동 집계를 생략했습니다.',
    }
  const revenue = columns.indexOf('revenue_vnd'),
    cost = columns.indexOf('cost_vnd')
  const dimensions = ['month', 'city', 'channel', 'product']
    .filter((k) => columns.includes(k))
    .map((name) => ({ name, index: columns.indexOf(name), groups: new Map() }))
  const totals = empty()
  const warnings = new Set()
  for (const [i, line] of lines.entries()) {
    const cells = fields(line)
    if (
      !cells ||
      cells.length !== columns.length ||
      ![cells[revenue], cells[cost]].every((c) => /^-?\d{1,18}$/.test(c))
    )
      return {
        warning:
          i +
          2 +
          '행의 열 수 또는 VND 정수 형식을 확인하세요. 부분 합계는 계산하지 않았습니다.',
      }
    if (cells.some((c) => summaryLabel.test(c)))
      return {
        warning:
          i +
          2 +
          '행에 합계 표기가 있어 중복 집계를 피하려고 계산을 보류했습니다. 합계 행을 제외하세요.',
      }
    const sales = BigInt(cells[revenue]),
      expense = BigInt(cells[cost])
    if (sales < 0n || expense < 0n)
      warnings.add('음수 행을 포함했습니다. 환불·비용 조정 여부를 확인하세요.')
    add(totals, sales, expense)
    for (const dim of dimensions) {
      const label = cells[dim.index]
      if (
        !label ||
        (dim.name === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(label))
      ) {
        warnings.add(
          dim.name +
            ' 값이 비었거나 형식이 잘못되어 해당 분류의 집계를 생략했습니다.',
        )
        dim.invalid = true
      }
      if (!dim.groups.has(label)) dim.groups.set(label, empty())
      add(dim.groups.get(label), sales, expense)
    }
  }
  const report = { total: metrics(totals) }
  for (const { name, groups, invalid } of dimensions) {
    if (invalid) continue
    if (groups.size > 36 || [...groups.keys()].some((k) => k.length > 80)) {
      warnings.add(
        name +
          ' 분류가 너무 많거나 이름이 길어 해당 분류의 집계를 생략했습니다.',
      )
      continue
    }
    let previous
    report[name] = [...groups.keys()].sort().map((label) => {
      const item = { label, ...metrics(groups.get(label)) }
      if (name === 'month' && previous) {
        if (consecutive(previous, label)) {
          const base = groups.get(previous).sales
          item.revenue_mom_pct = percent(groups.get(label).sales - base, base)
        } else
          warnings.add(
            '누락 월이 있어 해당 구간의 전월 대비 증감률을 생략했습니다.',
          )
      }
      previous = label
      return item
    })
  }
  if (warnings.size) report.warnings = [...warnings]
  return report
}
