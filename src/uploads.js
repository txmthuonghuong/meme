import { filesOf, isImage, maxBytes, maxFiles, maxText, sizeOf } from './files'
import { attachment, el } from './render'
import './uploads.css'

async function prepare(file, budget) {
  const name = file.name
  if (!file.size || file.size > 20 * 1024 * 1024)
    throw Error('비어 있거나 20MB를 넘는 파일입니다.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = Array.from(bytes, (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  if (signature.startsWith('255044462d') && /\.pdf$/i.test(name)) {
    if (file.size > budget)
      throw Error('PDF를 포함한 첨부 합계는 3MB까지입니다.')
    return {
      name,
      data: await read(file.slice(0, file.size, 'application/pdf')),
    }
  }
  if (/\.(txt|md|csv)$/i.test(name)) {
    if (file.size > maxText) throw Error('문서는 64KB까지 지원합니다.')
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(
        await file.arrayBuffer(),
      )
      if (text.includes('\0') || !text.trim()) throw Error()
    } catch {
      throw Error('내용이 있는 UTF-8 문서를 선택해 주세요.')
    }
    return { name, data: await read(file.slice(0, file.size, 'text/plain')) }
  }
  if (!/^(ffd8ff|89504e470d0a1a0a|52494646.{8}57454250)/.test(signature))
    throw Error('JPG, PNG, WebP, PDF, TXT, MD, CSV만 지원합니다.')
  const image = await createImageBitmap(file).catch(() => null)
  if (!image) throw Error('이미지를 읽을 수 없습니다.')
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    let scale = Math.min(1, 2400 / Math.max(image.width, image.height))
    for (let i = 0; i < 5; i++) {
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/webp', i === 0 ? 0.94 : 0.84)
      if (data.startsWith('data:image/') && sizeOf({ data }) <= budget)
        return { name, data }
      scale *= 0.76
    }
    throw Error('사진 용량을 줄이거나 새 대화에서 첨부해 주세요.')
  } finally {
    image.close()
  }
}
function read(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('파일을 읽지 못했습니다.'))
    reader.readAsDataURL(blob)
  })
}
export function setupUploads({ notice, history, busy }) {
  const $ = (s) => document.querySelector(s)
  const options = $('#options'),
    clip = $('#attach'),
    preview = $('#preview'),
    task = $('#task')
  let list = [],
    reading = false,
    version = 0
  function menu(open) {
    options.hidden = !open
    clip.setAttribute('aria-expanded', String(open))
  }
  clip.onclick = () => menu(options.hidden)
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#clip')) menu(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !options.hidden) {
      menu(false)
      clip.focus()
    }
  })
  for (const button of options.querySelectorAll('button'))
    button.onclick = () => {
      menu(false)
      const pick = button.dataset.pick
      if (pick === 'draw') {
        if (list.length)
          return notice(
            '이미지 생성은 텍스트만 지원합니다. 첨부를 먼저 삭제해 주세요.',
          )
        task.value = 'draw'
        $('textarea').focus()
        notice('생성할 이미지를 설명해 주세요.')
      } else $('#' + pick).click()
    }
  function paint() {
    preview.replaceChildren()
    preview.hidden = !list.length
    if (list.some(isImage)) preview.append(el('span', '', 'cat-state curious'))
    for (const f of list) {
      const tile = el('div', '', 'tile')
      const remove = el('button', '×', 'remove')
      remove.type = 'button'
      remove.setAttribute('aria-label', f.name + ' 삭제')
      remove.onclick = () => {
        list = list.filter((item) => item !== f)
        paint()
        notice('')
      }
      tile.append(attachment(f), remove)
      preview.append(tile)
    }
  }
  async function add(files) {
    if (!files.length || busy()) return
    if (reading) return notice('현재 파일을 준비한 뒤 다시 시도해 주세요.')
    if (files.length + list.length > maxFiles)
      return notice('한 번에 8개까지 첨부할 수 있습니다.')
    const token = version
    reading = true
    const errors = []
    try {
      const past = history().flatMap(filesOf)
      for (const [index, f] of files.entries()) {
        notice('첨부 준비 중 ' + (index + 1) + ' / ' + files.length)
        try {
          const all = [...past, ...list]
          const left = maxBytes - all.reduce((n, item) => n + sizeOf(item), 0)
          const budget = Math.floor(left / (files.length - index))
          const prepared = await prepare(
            f,
            /\.(pdf|txt|csv|md)$/i.test(f.name) ? left : budget,
          )
          if (version !== token) return
          if (sizeOf(prepared) > left)
            throw Error('대화당 3MB 한도를 초과했습니다.')
          if (
            [...all, prepared]
              .filter((x) => x.data.startsWith('data:text/'))
              .reduce((n, x) => n + sizeOf(x), 0) > maxText
          )
            throw Error('텍스트 문서는 대화당 64KB까지입니다.')
          list.push(prepared)
          task.value = 'auto'
          paint()
        } catch (e) {
          if (version !== token) return
          errors.push(f.name + ': ' + e.message)
        }
      }
      notice(errors.join(' · ') || '첨부는 전송 후 이 브라우저에 저장됩니다.')
    } finally {
      if (version === token) reading = false
    }
  }
  for (const picker of document.querySelectorAll('#clip input'))
    picker.onchange = () => {
      const files = Array.from(picker.files)
      picker.value = ''
      add(files)
    }
  document.addEventListener('paste', (e) => {
    if ($('dialog[open]')) return
    const files = Array.from(e.clipboardData.files).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (files.length) {
      e.preventDefault()
      add(files)
    }
  })
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    if (!busy()) $('form').classList.add('dropping')
  })
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) $('form').classList.remove('dropping')
  })
  document.addEventListener('drop', (e) => {
    $('form').classList.remove('dropping')
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    if (!$('dialog[open]')) add(Array.from(e.dataTransfer.files))
  })
  return {
    get files() {
      return list
    },
    get reading() {
      return reading
    },
    clear() {
      version++
      reading = false
      list = []
      paint()
      menu(false)
    },
  }
}

export function sendRequest(payload, notice, status) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/.netlify/functions/chat')
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.responseType = 'json'
    xhr.timeout = 62000
    xhr.onerror = () => reject(new TypeError())
    xhr.ontimeout = () => reject(new DOMException('', 'TimeoutError'))
    xhr.upload.onprogress = (e) => {
      if (payload.messages.some((m) => m.files.length) && e.lengthComputable)
        notice('업로드 중 ' + Math.round((e.loaded / e.total) * 100) + '%')
    }
    xhr.upload.onload = () => notice(status)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.answer)
        return resolve(xhr.response)
      reject(
        Error(
          xhr.response?.message ||
            {
              413: '첨부 파일의 용량을 줄여 주세요.',
              429: '요청 한도를 초과했습니다.',
              504: '시간이 초과되었습니다.',
            }[xhr.status] ||
            '서버 응답 오류입니다. 다시 시도해 주세요.',
        ),
      )
    }
    xhr.onreadystatechange = () => {
      if (xhr.readyState === 2) notice(status)
    }
    xhr.send(JSON.stringify(payload))
  })
}
