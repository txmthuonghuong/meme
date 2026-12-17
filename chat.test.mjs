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
