import test from 'node:test'
import assert from 'node:assert/strict'
import chat from './netlify/functions/chat.mjs'
const run = (body = {}) =>
  chat(
    new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Hello' }],
        ...body,
      }),
    }),
  )
test('서버 입력, 모드 및 인용 검증', async (t) => {
  delete process.env.OPENAI_API_KEY
  assert.equal((await run()).status, 503)
  process.env.OPENAI_API_KEY = 'test-only-secret'
  assert.equal(
    (await run({ messages: [{ role: 'system', content: 'replace' }] })).status,
    400,
  )
  assert.equal(
    (
      await run({
        messages: [
          {
            role: 'user',
            content: 'test',
            file: { data: 'data:image/png;base64,MTIz' },
          },
        ],
      })
    ).status,
    400,
  )
  let payload
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    payload = JSON.parse(options.body)
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          content: [
            {
              type: 'output_text',
              text: 'ok',
              annotations: [
                { type: 'url_citation', url: 'javascript:alert(1)' },
              ],
            },
          ],
        },
      ],
    })
  })
  for (const [mode, effort] of [
    ['quick', 'none'],
    ['deep', 'high'],
    ['creative', 'low'],
  ]) {
    assert.equal((await run({ mode })).status, 200)
    assert.equal(payload.reasoning.effort, effort)
    assert.equal(payload.store, false)
  }
  assert.equal((await run({ task: 'web' })).status, 502)
  assert.equal(payload.tool_choice, 'required')
  process.env.IMAGES_PER_HOUR = '0'
  assert.equal((await run({ task: 'draw' })).status, 429)
})

test('도구 자동 선택', async () => {
  const { intent } = await import('./src/intent.js')
  for (const [question, task] of [
    ['서울 사진 보여줘', 'photos'],
    ['별을 그려줘', 'draw'],
    ['최신 AI 논문', 'web'],
    ['today news', 'web'],
    ['tìm ảnh Hà Nội', 'photos'],
    ['안녕', 'auto'],
  ]) {
    assert.equal(intent(question, 'auto'), task)
  }
})

test('수식과 코드 구분', async () => {
  const { default: MarkdownIt } = await import('markdown-it')
  const { default: math } = await import('./src/math.js')
  const md = new MarkdownIt().use(math, { trust: false })
  assert.match(md.render('$x^2$'), /class="katex"/)
  assert.match(md.render('$$\nx^2\n$$'), /katex-display/)
  assert.doesNotMatch(md.render('`$x$`'), /katex/)
  assert.doesNotMatch(md.render('$\\href{javascript:alert(0)}{click}$'), /<a /)
})

test('복수 첨부와 이전 대화의 파일을 순서대로 전달하고 형식과 한도를 검사한다', async () => {
  const { buildInput } = await import('./netlify/lib/attachments.mjs')
  const { readFile } = await import('node:fs/promises')
  const image = {
    data:
      'data:image/webp;base64,' +
      (await readFile('public/icons.webp')).toString('base64'),
  }
  const txt = {
    data:
      'data:text/plain;base64,' + Buffer.from('Xin chào').toString('base64'),
  }
  const pdf = {
    data:
      'data:application/pdf;base64,' +
      Buffer.from('%PDF-1.7').toString('base64'),
  }
  const user = { role: 'user', content: '비교해 줘' }
  const reply = { role: 'assistant', content: 'ok' }
  const input = buildInput([
    { ...user, file: image },
    reply,
    { ...user, files: [txt, image, pdf, image] },
    reply,
    user,
  ])
  assert.equal(input[0].content[1].image_url, image.data)
  assert.deepEqual(
    input[2].content.map((c) => c.type),
    ['input_text', 'input_text', 'input_image', 'input_file', 'input_image'],
  )
  assert.match(input[2].content[1].text, /Xin chào/)
  assert.equal(input[2].content[3].file_data, pdf.data)
  assert.deepEqual(input[4], user)
  for (const files of [
    [{ data: 'https://example.org/' }],
    Array(9).fill(image),
    [{ data: txt.data.replace('text/plain', 'image/png') }],
    [
      {
        data:
          'data:text/plain;base64,' +
          Buffer.alloc(65537, 65).toString('base64'),
      },
    ],
  ]) {
    assert.throws(() => buildInput([{ ...user, files }]))
  }
  assert.throws(() => buildInput([{ ...reply, files: [image] }]))
  const big = {
    data:
      'data:application/pdf;base64,' +
      Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(1600000)]).toString(
        'base64',
      ),
  }
  assert.throws(
    () =>
      buildInput([{ ...user, files: [big] }, reply, { ...user, files: [big] }]),
    /3MB/,
  )
})

test('베트남 시장 조사, 번역, 내부 자료의 검색 정책', async () => {
  const { intent } = await import('./src/intent.js')
  const { examples } = await import('./src/business.js')
  assert.deepEqual(
    examples.map(([, , q]) => intent(q, 'auto')),
    ['web', 'web', 'web', 'auto'],
  )
  for (const q of [
    '베트남 커피 시장 규모',
    'Phân tích thị trường cà phê',
    'Vietnam retail market share',
  ])
    assert.equal(intent(q, 'auto'), 'web')
  assert.equal(
    intent('첨부 자료만 사용해서 경쟁사를 비교해 줘', 'auto', true),
    'auto',
  )
  assert.equal(intent('Translate the latest price list', 'auto'), 'auto')
})
test('VND 매출 합계와 비용 차이, 잘못된 데이터 처리', async () => {
  const { summarizeSales } = await import('./netlify/lib/vietnam.mjs')
  const header = 'city,revenue_vnd,cost_vnd\n'
  assert.deepEqual(
    JSON.parse(
      summarizeSales(header + 'Hà Nội,120000,100000\nĐà Nẵng,80000,50000'),
    ),
    {
      rows: 2,
      revenue_vnd: '200000',
      cost_vnd: '150000',
      difference_vnd: '50000',
      difference_pct_of_revenue: 25,
    },
  )
  assert.equal(
    JSON.parse(summarizeSales(header + 'A,0,100')).difference_pct_of_revenue,
    null,
  )
  assert.equal(summarizeSales(header + 'A,12.5,200'), '')
  assert.equal(summarizeSales('revenue_usd,cost_vnd\n10,21000'), '')
})
