import { events } from '../../src/sse.js'
import { sources } from './media.mjs'

export function result(data, task, key) {
  const answer = data?.output
    ?.filter((item) => item.type === 'message' && item.role === 'assistant')
    .flatMap((item) => item.content)
    .filter((part) => ['output_text', 'refusal'].includes(part.type))
    .map((part) => part.text || part.refusal)
    .join('\n')
    .trim()
  if (data?.status !== 'completed' || !answer || answer.includes(key))
    return {
      error: '응답 오류',
      message: '완전한 답변을 받지 못했습니다. 다시 시도해 주세요.',
    }
  const citations = sources(data)
  if (
    (task === 'web' || data.output.some((i) => i.type === 'web_search_call')) &&
    !citations.length
  )
    return {
      error: '출처 없음',
      message: '확인 가능한 출처를 받지 못했습니다. 검색어를 바꿔 주세요.',
    }
  return { answer, sources: citations }
}

export function relay(upstream, { task, key, question, signal }) {
  const reader = upstream.body.getReader()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let cancelled = false
  const stream = new ReadableStream({
    async start(controller) {
      let finished = false,
        pending = '',
        searched = false
      function send(event) {
        if (finished || cancelled) return
        const text = JSON.stringify(event)
        if (text.includes(key)) throw Error()
        controller.enqueue(encoder.encode('data: ' + text + '\n\n'))
      }
      function fail(message) {
        send({ type: 'error', message })
        finished = true
      }
      // Hold any suffix that could be the beginning of a credential split across deltas.
      function delta(chunk) {
        pending += chunk
        if (pending.includes(key)) throw Error()
        let n = Math.min(key.length - 1, pending.length)
        while (n && !pending.endsWith(key.slice(0, n))) n--
        if (pending.length > n)
          send({ type: 'delta', text: pending.slice(0, pending.length - n) })
        pending = n ? pending.slice(-n) : ''
      }
      const parse = events((event) => {
        if (finished || cancelled) return
        switch (event.type) {
          case 'response.web_search_call.in_progress':
          case 'response.web_search_call.searching':
            searched = true
            send({
              type: 'status',
              text: /베트남|Vietnam|Việt Nam/i.test(question)
                ? '베트남 시장 자료 검색 중...'
                : '웹 자료 검색 중...',
            })
            break
          case 'response.web_search_call.completed':
          case 'response.output_item.added':
            if (
              event.type === 'response.output_item.added' &&
              event.item?.type !== 'reasoning'
            )
              break
            if (
              /경쟁사|competitor|đối thủ/i.test(question) &&
              /비교|분석|compar|phân tích|so sánh/i.test(question)
            )
              send({ type: 'status', text: '경쟁사 정보 비교 중...' })
            else if (/진출|전략|strategy|chiến lược/i.test(question))
              send({ type: 'status', text: '비즈니스 전략 분석 중...' })
            break
          case 'response.output_text.delta':
            delta(event.delta)
            break
          case 'response.refusal.delta':
            delta(event.delta)
            break
          case 'response.output_text.annotation.added':
            if (event.annotation?.type === 'url_citation')
              send({
                type: 'source',
                url: event.annotation.url,
                title: event.annotation.title,
              })
            break
          case 'response.completed': {
            const data = result(event.response, searched ? 'web' : task, key)
            if (data.error) fail(data.message)
            else {
              send({ type: 'done', ...data })
              finished = true
            }
            break
          }
          case 'response.failed':
          case 'response.incomplete':
          case 'error':
            fail(
              event.code === 'rate_limit_exceeded'
                ? 'API 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.'
                : event.response?.incomplete_details?.reason ===
                    'max_output_tokens'
                  ? '출력 한도에 도달했습니다. 질문 범위를 줄여 주세요.'
                  : '모델이 응답을 완료하지 못했습니다. 다시 시도해 주세요.',
            )
        }
      })
      try {
        while (!finished) {
          const { done, value } = await reader.read()
          if (done) break
          parse(decoder.decode(value, { stream: true }))
        }
        if (!finished) fail('응답 스트림이 중간에 끊겼습니다.')
      } catch {
        if (!finished)
          fail(
            signal.aborted
              ? '응답 시간이 초과되었습니다.'
              : '스트리밍 연결이 끊겼습니다.',
          )
      } finally {
        finished = true
        if (!cancelled) controller.close()
        await reader.cancel().catch(() => {})
      }
    },
    cancel() {
      cancelled = true
      return reader.cancel()
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
