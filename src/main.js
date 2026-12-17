import { setupUploads } from './uploads'
import { filesOf } from './files'
import { setupCards, unfinished } from './cards'
import { sendRequest, contextFor } from './request'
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
  Images,
  Camera,
  FilePlus,
  Sparkles,
  Paperclip,
  ChevronDown,
} from 'lucide'
import { el, historyRow, message, renderMarkdown } from './render'
import { intent } from './intent'
const $ = (s) => document.querySelector(s)
for (const i of document.querySelectorAll('i'))
  i.replaceWith(
    createElement(
      {
        Images,
        Camera,
        FilePlus,
        Sparkles,
        PanelLeft,
        Plus,
        X,
        ArrowUp,
        Globe,
        Zap,
        Paperclip,
        ChevronDown,
      }[i.dataset.icon],
    ),
  )
const input = $('textarea'),
  form = $('form'),
  log = $('#log'),
  dialog = $('dialog'),
  mode = $('#mode'),
  task = $('#task')
const statusLine = $('[role=status]')
function notice(t) {
  if (statusLine.textContent !== t) statusLine.textContent = t
}
let chats = [],
  current,
  busy = false,
  db
const uploads = setupUploads({
  notice,
  history: () => current?.messages || [],
  busy: () => busy,
})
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
  transient = []
  current = c
  dialog.close()
  input.value = ''
  resize()
  uploads.clear()
  notice('')
  task.value = 'auto'
  mode.value = c?.mode || 'quick'
  render(c?.messages)
  input.focus()
}
document
  .querySelectorAll('.fresh')
  .forEach((b) => (b.onclick = () => openChat()))
setupCards(input, (question, value) => {
  if (busy) return
  input.value = question
  mode.value = value
  task.value = 'auto'
  resize()
  form.requestSubmit()
})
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
  if (uploads.reading) return notice('첨부 파일을 준비하는 중입니다.')
  const files = uploads.files
  const question = retry
    ? old.at(-2)
    : {
        role: 'user',
        content:
          input.value.trim() || (files.length ? '첨부 자료를 분석해 줘.' : ''),
        files,
        attachmentOnly: !input.value.trim(),
        task: task.value,
      }
  if (!question.content) return input.focus()
  if (unfinished(question.content)) {
    notice('대괄호 안에 분석할 대상이나 번역할 원문을 입력해 주세요.')
    return input.focus()
  }
  const messages = [...(retry ? old.slice(0, -2) : old), question]
  const attached = filesOf(question).length > 0
  const tool = intent(question.content, question.task, attached)
  if (attached && ['photos', 'draw'].includes(tool))
    return notice('파일 분석에는 자동 모드를 선택해 주세요.')
  if (
    tool === 'draw' &&
    !confirm('API 비용이 발생할 수 있습니다. 이미지를 한 장 생성할까요?')
  )
    return
  const nearBottom = () =>
    log.scrollHeight - log.scrollTop - log.clientHeight < 60
  let follow = log.hidden || nearBottom()
  busy = true
  const controller = new AbortController()
  const stop = $('#stop')
  stop.onclick = () => controller.abort()
  stop.hidden = false
  $('#send').hidden = true
  form.setAttribute('aria-busy', 'true')
  const controls = document.querySelectorAll(
    'header button,#clip button,#preview button,select,#examples button',
  )
  controls.forEach((b) => (b.disabled = true))
  transient.forEach((node) => node.remove())
  transient = []
  const previous = log.lastElementChild
  const regenerate = previous?.querySelector('.regenerate')
  if (regenerate) regenerate.hidden = true
  if (retry) previous.hidden = true
  else {
    const user = message(question, null, notice)
    user.classList.add('just-sent')
    log.append(user)
    transient.push(user)
    input.value = ''
    resize()
  }
  $('#intro').hidden = true
  log.hidden = false
  const row = el('article', '', 'assistant streaming')
  const body = el('div', '', 'markdown')
  log.append(row)
  transient.push(row)
  if (follow) log.scrollTop = log.scrollHeight
  const sources = []
  let text = '',
    frame
  const track = () => {
    follow = nearBottom()
  }
  log.addEventListener('scroll', track)
  const update = () => {
    frame = null
    renderMarkdown(body, { content: text, sources })
    if (follow) log.scrollTop = log.scrollHeight
  }
  function event(e) {
    if (e.type === 'source') sources.push(e)
    if (e.type === 'delta') {
      if (!text) {
        notice('답변 작성 중...')
        row.append(el('b', 'meme', 'logo'), body)
      }
      text += e.text
    }
    if (!frame) frame = requestAnimationFrame(update)
  }
  notice('질문 분석 중...')
  try {
    const data = await sendRequest(
      {
        messages: contextFor(
          (['photos', 'draw'].includes(tool) ? [question] : messages).map(
            (m) => ({
              role: m.role,
              content: m.content,
              files: filesOf(m).map(({ data }) => ({ data })),
            }),
          ),
        ),
        mode: mode.value,
        task: tool,
      },
      controller.signal,
      notice,
      event,
    )
    const answer = {
      ...data,
      role: 'assistant',
      content: data.answer,
      mode: mode.value,
    }
    const final = message(answer, () => submit(true), notice)
    final.classList.add('finished')
    row.replaceWith(final)
    transient = []
    if (retry) previous.remove()
    else regenerate?.remove()
    current = {
      id: current?.id || crypto.randomUUID(),
      time: Date.now(),
      mode: mode.value,
      messages: [...messages, answer],
    }
    chats = [current, ...chats.filter((c) => c.id !== current.id)]
    notice('')
    save()
    if (!retry) {
      uploads.clear()
      task.value = 'auto'
    }
  } catch (error) {
    if (text) {
      cancelAnimationFrame(frame)
      update()
    }
    row.classList.add('unfinished')
    const reason = controller.signal.aborted
      ? '답변을 중지했습니다.'
      : error.message
    row.append(el('p', reason, 'failed'))
    const again = el('button', '다시 시도', 'retry')
    again.onclick = () => {
      if (!retry) {
        input.value = question.attachmentOnly ? '' : question.content
        resize()
        task.value = question.task
      }
      submit(retry)
    }
    row.append(again)
    if (retry) previous.hidden = false
    else if (!input.value && !question.attachmentOnly) {
      input.value = question.content
      resize()
    }
    if (regenerate) regenerate.hidden = false
    notice('')
  } finally {
    cancelAnimationFrame(frame)
    log.removeEventListener('scroll', track)
    busy = false
    form.removeAttribute('aria-busy')
    controls.forEach((b) => (b.disabled = false))
    stop.onclick = null
    stop.hidden = true
    $('#send').hidden = false
    if (follow) log.scrollTop = log.scrollHeight
  }
}
let transient = []
render()
