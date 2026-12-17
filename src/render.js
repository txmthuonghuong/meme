import { filesOf, isImage } from './files'
import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import math from './math.js'
import 'katex/dist/katex.min.css'
import { createElement, Copy, RefreshCw, Trash2 } from 'lucide'
const md = new MarkdownIt({ linkify: true, breaks: true }).use(math, {
  trust: false,
  maxSize: 12,
  maxExpand: 500,
})
md.disable('image')
function safe(url) {
  try {
    const u = new URL(url)
    return (
      ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password
    )
  } catch {
    return false
  }
}
md.validateLink = safe
export function el(tag, text = '', cls = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = cls
  return node
}
export function action(icon, label, fn) {
  const b = el('button')
  b.title = label
  b.setAttribute('aria-label', label)
  b.append(createElement(icon))
  b.onclick = fn
  return b
}
export function historyRow(title, open, remove) {
  const row = el('div', '', 'line'),
    b = el('button', title)
  b.onclick = open
  row.append(b, action(Trash2, '삭제', remove))
  return row
}
function link(url, title) {
  const a = el('a', title)
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}
const viewer = document.querySelector('#viewer')
const enlarged = viewer.querySelector('img')
viewer.onclick = (e) => {
  if (e.target !== enlarged) viewer.close()
}
enlarged.onclick = () => viewer.classList.toggle('expanded')
viewer.onclose = () => {
  viewer.classList.remove('expanded')
  enlarged.removeAttribute('src')
  enlarged.alt = ''
}
export function attachment(file) {
  if (!isImage(file)) return el('small', file.name, 'document-name')
  const button = el('button', '', 'zoom')
  button.type = 'button'
  button.setAttribute('aria-label', file.name + ' 확대')
  const img = el('img', '', 'thumb')
  img.alt = file.name
  img.src = file.data
  button.append(img)
  button.onclick = () => {
    enlarged.src = file.data
    enlarged.alt = file.name
    viewer.showModal()
  }
  return button
}
function copyButton(label, text, notice) {
  return action(Copy, label, async () => {
    try {
      await navigator.clipboard.writeText(text)
      notice('복사했습니다.')
    } catch {
      notice('클립보드 권한을 확인해 주세요.')
    }
  })
}
export function message(m, retry, notice) {
  const row = el('article', '', m.role)
  if (m.role === 'user') {
    const files = filesOf(m)
    if (files.length) {
      const strip = el('div', '', 'file-strip')
      strip.append(...files.map(attachment))
      row.append(strip)
    }
    if (!m.attachmentOnly) row.append(el('div', m.content))
    return row
  }
  row.append(el('b', 'meme', 'logo'))
  const body = el('div', '', 'markdown')
  renderMarkdown(body, m)
  const mode = { quick: 'Quick', deep: 'Deep Think', creative: 'Creative' }[
    m.mode
  ]
  if (mode) row.append(el('span', mode, 'answer-mode'))
  for (const code of body.querySelectorAll('pre > code')) {
    const bar = el(
      'div',
      code.className.replace(/^language-/, '') || 'Code',
      'code-tools',
    )
    bar.append(copyButton('코드 복사', code.textContent, notice))
    code.parentElement.before(bar)
  }
  row.append(body)
  if (m.image) {
    const a = el('a', '이미지 다운로드 ↓')
    a.download = 'meme.jpg'
    a.href = m.image
    const img = el('img', '', 'art')
    img.src = m.image
    row.append(img, a)
  }
  const gallery = el('div', '', 'gallery')
  for (const item of [...(m.images || []), ...(m.sources || [])]) {
    if (!safe(item.url)) continue
    const a = link(item.url, item.title)
    if (
      item.src?.startsWith('https://upload.wikimedia.org/') ||
      item.src?.startsWith('https://api.openverse.org/')
    ) {
      const img = el('img')
      img.referrerPolicy = 'no-referrer'
      img.alt = item.title
      img.onerror = () => {
        if (
          item.fallback &&
          /^https:\/\/([a-z0-9-]+\.)*staticflickr\.com\//i.test(
            item.fallback,
          ) &&
          img.src !== item.fallback
        ) {
          img.src = item.fallback
          return
        }
        a.classList.add('unavailable')
        img.replaceWith(el('p', '미리보기 오류 · 원본 열기'))
      }
      img.src = item.src
      a.prepend(img)
    } else a.append(el('small', item.url))
    gallery.append(a)
  }
  if (gallery.childElementCount) row.append(gallery)
  const actions = el('div', '', 'line')
  actions.append(copyButton('답변 복사', m.content, notice))
  if (retry) {
    const regenerate = action(RefreshCw, '다시 생성', retry)
    regenerate.className = 'regenerate'
    actions.append(regenerate)
  }
  row.append(actions)
  return row
}

export function renderMarkdown(body, m) {
  body.innerHTML = DOMPurify.sanitize(md.render(m.content), {
    FORBID_TAGS: ['style', 'img', 'iframe', 'object'],
  })
  const urls = new Set(m.sources?.map((s) => s.url))
  for (const a of body.querySelectorAll('a')) {
    if (!safe(a.href) || !urls.has(a.getAttribute('href')))
      a.replaceWith(a.textContent)
    else {
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    }
  }
}
