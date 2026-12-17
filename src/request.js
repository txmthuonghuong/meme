import { events } from './sse'

// Keep XHR upload progress while reading the SSE response incrementally.
export function sendRequest(payload, signal, notice, onEvent) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let offset = 0,
      complete = false
    const error = (message) => {
      reject(new Error(message))
      xhr.abort()
    }
    const parse = events((event) => {
      if (complete) return
      if (event.type === 'done' && event.answer?.trim()) {
        complete = true
        resolve({ answer: event.answer, sources: event.sources })
      } else if (event.type === 'error') error(event.message)
      else if (event.type === 'status') notice(event.text)
      else onEvent(event)
    })
    function read() {
      const chunk = xhr.responseText.slice(offset)
      offset += chunk.length
      try {
        parse(chunk)
      } catch {
        error('스트리밍 데이터를 읽을 수 없습니다.')
      }
    }
    const streaming = () =>
      xhr.getResponseHeader('content-type')?.includes('text/event-stream')
    xhr.open('POST', '/.netlify/functions/chat')
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.setRequestHeader('Accept', 'text/event-stream, application/json')
    xhr.timeout = 62000
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.onabort = () =>
      reject(new DOMException('답변을 중지했습니다.', 'AbortError'))
    xhr.onerror = () =>
      reject(Error('네트워크 연결이 끊겼습니다. 연결 상태를 확인해 주세요.'))
    xhr.ontimeout = () => reject(Error('서버 응답 시간이 초과되었습니다.'))
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && payload.messages.some((m) => m.files.length))
        notice('업로드 중 ' + Math.round((e.loaded / e.total) * 100) + '%')
    }
    xhr.upload.onload = () =>
      notice(
        { draw: '이미지 생성 요청 중...', photos: '사진 검색 요청 중...' }[
          payload.task
        ] || '질문 분석 중...',
      )
    xhr.onprogress = () => {
      if (streaming()) read()
    }
    xhr.onload = () => {
      if (streaming()) {
        read()
        if (!complete) reject(Error('스트리밍 연결이 완료 전에 끊겼습니다.'))
        return
      }
      let data
      try {
        data = JSON.parse(xhr.responseText)
      } catch {}
      if (xhr.status === 200 && data?.answer) return resolve(data)
      reject(
        Error(
          data?.message ||
            {
              401: '인증에 실패했습니다.',
              403: 'API 접근 권한을 확인해 주세요.',
              413: '첨부 용량을 줄여 주세요.',
              429: '요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.',
              504: '서버 응답 시간이 초과되었습니다.',
            }[xhr.status] ||
            '채팅 API에 연결하지 못했습니다. 서버 실행 상태를 확인해 주세요.',
        ),
      )
    }
    xhr.send(JSON.stringify({ ...payload, stream: true }))
  })
}

// Drop whole old turns first, never break user/assistant pairs or lose file references.
export function contextFor(messages) {
  let remaining = 40000
  const turns = []
  for (let i = messages.length - 1; i >= 0; i -= 2) {
    const pair = messages.slice(i, i + 2)
    const length = pair.reduce((n, m) => n + m.content.length, 0)
    if (
      i === messages.length - 1 ||
      remaining > 0 ||
      pair[0].files.length ||
      i === 0
    ) {
      turns.push(pair)
      remaining -= length
    }
  }
  return turns.reverse().flat()
}
