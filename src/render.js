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
export function attachment(file) {
  if (file.data.startsWith('data:application/pdf'))
    return el('small', 'PDF · ' + file.name)
  const img = el('img', '', 'thumb')
  img.src = file.data
  img.alt = file.name
  return img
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
    if (m.file) row.append(attachment(m.file))
    row.append(el('div', m.content))
    return row
  }
  row.append(el('b', 'meme', 'logo'))
  const body = el('div', '', 'markdown')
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
  if (retry) actions.append(action(RefreshCw, '다시 생성', retry))
  row.append(actions)
  return row
}
