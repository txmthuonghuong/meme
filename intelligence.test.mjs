import test from 'node:test'
import assert from 'node:assert/strict'
import { salesReport } from './netlify/lib/sales.mjs'
import { buildInput } from './netlify/lib/attachments.mjs'
import { intent } from './src/intent.js'
import { sources } from './netlify/lib/media.mjs'
const header = 'month,city,channel,product,revenue_vnd,cost_vnd\n'
const csv =
  header +
  '2025-12,Hà Nội,Store,"Cà phê, size L",100,60\n2026-01,Đà Nẵng,Web,Tea,140,120\n2026-03,Hà Nội,Web,Tea,160,200'
test('월별 증감률, 연도 경계, 누락 월 및 독립적인 분류 기준', () => {
  const r = salesReport(csv)
  assert.equal(r.total.difference_pct_of_revenue, 5)
  assert.equal(r.month[1].revenue_mom_pct, 40)
  assert.equal(r.month[2].revenue_mom_pct, undefined)
  assert.match(r.warnings[0], /누락 월/)
  assert.equal(r.city.find((c) => c.label === 'Hà Nội').revenue_vnd, '260')
  assert.equal(r.channel.find((c) => c.label === 'Web').difference_vnd, '-20')
  assert.equal(r.product[0].label, 'Cà phê, size L')
})
test('합계, 잘못된 값, 누락 분류, 0 분모, 큰 금액', () => {
  for (const name of ['합계', 'Tổng cộng', 'Total'])
    assert.match(
      salesReport(csv + '\n2026-03,' + name + ',A,B,400,380').warning,
      /중복/,
    )
  assert.match(salesReport(csv + '\n2026-04,A,B,C,100x,2').warning, /5행/)
  const r = salesReport(
    header + '2026-01,,A,B,0,5\n2026-02,HCM,A,B,999999999999999999,1',
  )
  assert.equal(r.month[1].revenue_mom_pct, null)
  assert.equal(r.city, undefined)
  assert.equal(r.total.difference_vnd, '999999999999999993')
})
test('첨부마다 검산 결과와 원문을 구별한다', () => {
  const file = {
    data: 'data:text/plain;base64,' + Buffer.from(csv).toString('base64'),
  }
  const [m] = buildInput([
    { role: 'user', content: '분석', files: [file, file] },
  ])
  assert.match(m.content[1].text, /revenue_mom_pct/)
  assert.match(m.content[3].text, /첨부 2/)
  assert.ok(m.content[4].text.endsWith(csv))
})
test('국가 통계와 내부 데이터, 개념 설명을 구별한다', () => {
  for (const q of [
    '베트남 GDP 성장률',
    'Vietnam retail sales',
    'Lạm phát Việt Nam',
  ])
    assert.equal(intent(q, 'auto'), 'web')
  for (const q of [
    '베트남 GDP 개념 설명',
    '첨부 자료만 사용해서 베트남 수출액 비교',
    'hello',
  ])
    assert.equal(intent(q, 'auto'), 'auto')
})
test('잘못된 인용 및 URL 자격 증명을 걸러낸다', () => {
  const annotations = [
    'https://',
    'https://user:pwd@example.com',
    'javascript:alert(1)',
    'https://example.org/',
  ].map((url) => ({ url, type: 'url_citation' }))
  assert.deepEqual(sources({ output: [{ content: [{ annotations }] }] }), [
    { url: 'https://example.org/', title: 'example.org' },
  ])
})
