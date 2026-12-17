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

test('SSE 조각을 UTF-8 경계와 관계없이 전달하고 인용을 보존한다', async (t) => {
  process.env.OPENAI_API_KEY = 'local-unit-test-token'
  const { events } = await import('./src/sse.js')
  const text = '베트남 시장'
  const citation = {
    type: 'url_citation',
    title: '링크',
    url: 'https://example.org/',
  }
  const wire = [
    { type: 'response.web_search_call.searching' },
    { type: 'response.output_text.delta', delta: '베트남 ' },
    { type: 'response.output_text.delta', delta: '시장' },
    {
      type: 'response.completed',
      response: {
        status: 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text, annotations: [citation] }],
          },
        ],
      },
    },
  ]
    .map((e) => 'data: ' + JSON.stringify(e) + '\r\n\r\n')
    .join('')
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls++
    const body = JSON.parse(options.body)
    assert.equal(body.stream, true)
    assert.equal(body.parallel_tool_calls, true)
    return new Response(
      new ReadableStream({
        start(c) {
          for (const byte of new TextEncoder().encode(wire))
            c.enqueue(Uint8Array.of(byte))
          c.close()
        },
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
  })
  const res = await run({
    stream: true,
    mode: 'deep',
    messages: [{ role: 'user', content: '베트남 시장 규모' }],
  })
  const output = []
  const parse = events((item) => output.push(item))
  for (const char of await res.text()) parse(char)
  assert.equal(calls, 1)
  assert.equal(output[0].text, '베트남 시장 자료 검색 중...')
  assert.equal(
    output
      .filter((e) => e.type === 'delta')
      .map((e) => e.text)
      .join(''),
    text,
  )
  assert.equal(output.at(-1).sources[0].url, citation.url)
})
test('스트림 조기 종료와 분할된 비밀 문자열 차단', async () => {
  const { relay } = await import('./netlify/lib/stream.mjs')
  for (const deltas of [['일부 응답'], ['일부', 'unit-test-', 'secret']]) {
    const res = relay(
      new Response(
        deltas
          .map(
            (delta) =>
              'data: ' +
              JSON.stringify({ type: 'response.output_text.delta', delta }) +
              '\n\n',
          )
          .join(''),
      ),
      { key: 'unit-test-secret', signal: new AbortController().signal },
    )
    const text = await res.text()
    assert.match(text, /"type":"error"/)
    assert.doesNotMatch(text, /unit-test-|secret/)
  }
})
test('일반 개념과 아이디어는 검색 없이 처리하고 시장 통계는 검색한다', async () => {
  const { intent } = await import('./src/intent.js')
  assert.equal(intent('시장 점유율 계산법', 'auto'), 'auto')
  assert.equal(intent('상품 마케팅 아이디어', 'auto'), 'auto')
  assert.equal(intent('베트남 최신 환율', 'auto'), 'web')
})
