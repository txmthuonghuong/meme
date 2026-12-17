import './mascot.js'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource-variable/inter/index.css'
import '@fontsource/caveat/latin-600.css'
import './style.css'
import {
  createElement,
  PanelLeft,
  Plus,
  X,
  ArrowUp,
  Globe,
  Zap,
  Paperclip,
  ChevronDown,
} from 'lucide'
import { el, historyRow, attachment, message } from './render'
import { intent } from './intent'
const $ = (s) => document.querySelector(s)
for (const i of document.querySelectorAll('i'))
  i.replaceWith(
    createElement(
      { PanelLeft, Plus, X, ArrowUp, Globe, Zap, Paperclip, ChevronDown }[
        i.dataset.icon
      ],
    ),
  )
const input = $('textarea'),
  form = $('form'),
  log = $('#log'),
  dialog = $('dialog'),
  mode = $('#mode'),
  task = $('#task'),
  picker = $('input[type=file]'),
  preview = $('#preview')
const notice = (t) => ($('[role=status]').textContent = t)
let chats = [],
  current,
  file,
  busy = false,
  db
const request = indexedDB.open('meme', 1)
request.onupgradeneeded = () =>
  request.result.createObjectStore('chats', { keyPath: 'id' })
request.onerror = () => notice('이 브라우저에서는 기록을 저장할 수 없습니다.')
request.onsuccess = () => {
  db = request.result
  db.transaction('chats').objectStore('chats').getAll().onsuccess = (e) => {
    chats = e.target.result.sort((a, b) => b.time - a.time)
    historyList()
  }
}
function save(id) {
  if (!db) return notice('기록 저장소를 사용할 수 없습니다.')
  const tx = db.transaction('chats', 'readwrite')
  tx.onabort = () =>
    notice('기록 변경을 저장하지 못했습니다. 브라우저 용량을 확인해 주세요.')
  const store = tx.objectStore('chats')
  if (id) store.delete(id)
  else store.put(current)
}
function historyList() {
  $('#history').replaceChildren(
    ...chats.map((c) =>
      historyRow(
        c.messages[0].content.slice(0, 48),
        () => openChat(c),
        () => {
          if (busy || !confirm('첨부 파일과 대화를 삭제할까요?')) return
          chats = chats.filter((x) => x !== c)
          save(c.id)
          if (c === current) openChat()
          historyList()
        },
      ),
    ),
  )
  if (!chats.length) $('#history').textContent = '저장된 대화가 없습니다.'
}
$('#menu').onclick = () => {
  historyList()
  dialog.showModal()
}
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.clientX > dialog.offsetWidth) dialog.close()
}
function render(messages = []) {
  $('#intro').hidden = !!messages.length
  log.hidden = !messages.length
  log.replaceChildren(
    ...messages.map((m, i) =>
      message(
        m,
        i === messages.length - 1 && !busy ? () => submit(true) : null,
        notice,
      ),
    ),
  )
  const last = log.lastElementChild
  if (last) {
    const start =
      last.getBoundingClientRect().top -
      log.getBoundingClientRect().top +
      log.scrollTop
    log.scrollTop = Math.max(0, start - 20)
  }
}
function openChat(c) {
  if (busy) return
  current = c
  dialog.close()
  input.value = ''
  resize()
  setFile()
  notice('')
  task.value = 'auto'
  mode.value = c?.mode || 'quick'
  render(c?.messages)
  input.focus()
}
document
  .querySelectorAll('.fresh')
  .forEach((b) => (b.onclick = () => openChat()))
;[
  ['논리적 사고', 'deep', '다음 주장의 전제와 논리적 오류를 분석해 줘. '],
  ['학술 연구', 'deep', '다음 주제의 주요 논문과 연구 한계를 정리해 줘. '],
  ['창의적 글쓰기', 'creative', '다음 소재로 짧은 이야기를 써 줘. '],
  [
    '번역 및 언어 학습',
    'quick',
    '다음 문장을 번역하고 주요 표현을 설명해 줘. ',
  ],
].forEach(([title, value, prompt], i) => {
  const b = el('button')
  b.append(el('small', '0' + (i + 1) + '.'), el('strong', title), el('span'))
  b.onclick = () => {
    mode.value = value
    task.value = 'auto'
    input.value = prompt
    resize()
    input.focus()
  }
  $('#examples').append(b)
})
function setFile(f) {
  file = f
  picker.value = ''
  preview.hidden = !f
  preview.replaceChildren()
  if (f) preview.append(attachment(f), ' ×')
}
preview.onclick = () => {
  setFile()
  notice('')
}
$('#attach').onclick = () => picker.click()
picker.onchange = () => {
  const f = picker.files[0]
  if (!f) return
  if (
    !picker.accept.split(',').includes(f.type) ||
    !f.size ||
    f.size > 3145728
  ) {
    picker.value = ''
    return notice('JPG, PNG, WebP, PDF 파일을 3MB 이하로 첨부해 주세요.')
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (picker.files[0] === f) {
      setFile({ name: f.name, data: reader.result })
      task.value = 'auto'
      notice('첨부는 이 브라우저에 저장되고 대화와 함께 API로 전송됩니다.')
    }
  }
  reader.onerror = () => {
    picker.value = ''
    notice('파일을 읽지 못했습니다.')
  }
  reader.readAsDataURL(f)
}
function resize() {
  input.style.height = 'auto'
  input.style.height = Math.min(140, input.scrollHeight) + 'px'
}
input.oninput = resize
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    form.requestSubmit()
  }
}
form.onsubmit = (e) => {
  e.preventDefault()
  submit(false)
}
async function submit(retry) {
  if (busy) return
  const old = current?.messages || []
  const question = retry
    ? old.at(-2)
    : {
        role: 'user',
        content: input.value.trim() || (file ? '첨부 자료를 분석해 줘.' : ''),
        file,
        task: task.value,
      }
  if (picker.files.length) return notice('첨부 파일을 읽는 중입니다.')
  if (!question.content) return input.focus()
  const messages = [...(retry ? old.slice(0, -2) : old), question]
  if (
    messages.reduce((sum, m) => sum + (m.file?.data.length || 0), 0) > 4194328
  )
    return notice(
      '대화의 첨부 합계가 3MB를 넘었습니다. 새 대화를 시작해 주세요.',
    )
  const tool = intent(question.content, question.task, question.file)
  if (question.file && ['photos', 'draw'].includes(tool))
    return notice('파일 분석에는 자동 모드를 선택해 주세요.')
  if (
    tool === 'draw' &&
    !confirm('API 비용이 발생할 수 있습니다. 이미지를 한 장 생성할까요?')
  )
    return
  busy = true
  const controls = document.querySelectorAll(
    'header button,form button,textarea,select',
  )
  controls.forEach((b) => (b.disabled = true))
  render(messages)
  notice(
    {
      photos: '정보를 검색하고 있습니다',
      web: '정보를 검색하고 있습니다',
      draw: '이미지를 생성하고 있습니다',
    }[tool] || '답변을 작성하고 있습니다…',
  )
  try {
    const response = await fetch('/.netlify/functions/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(62000),
      body: JSON.stringify({
        messages: messages.map(({ role, content, file }) => ({
          role,
          content,
          file,
        })),
        mode: mode.value,
        task: tool,
      }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok || !data?.answer)
      throw Error(
        data?.message ||
          { 429: '요청 한도를 초과했습니다.', 504: '시간이 초과되었습니다.' }[
            response.status
          ] ||
          '서버 응답 오류입니다. 다시 시도해 주세요.',
      )
    current = {
      id: current?.id || crypto.randomUUID(),
      time: Date.now(),
      mode: mode.value,
      messages: [
        ...messages,
        { ...data, role: 'assistant', content: data.answer, mode: mode.value },
      ],
    }
    chats = [current, ...chats.filter((c) => c.id !== current.id)]
    notice('')
    save()
    if (!retry) {
      input.value = ''
      resize()
      setFile()
      task.value = 'auto'
    }
  } catch (e) {
    notice(
      e.name === 'TimeoutError'
        ? '시간 초과 · 다시 시도해 주세요.'
        : e instanceof TypeError
          ? '네트워크 연결을 확인해 주세요.'
          : e.message,
    )
  } finally {
    busy = false
    controls.forEach((b) => (b.disabled = false))
    render(current?.messages)
    input.focus()
  }
}
render()
