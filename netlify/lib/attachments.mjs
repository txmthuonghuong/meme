import { summarizeSales } from './vietnam.mjs'
import { filesOf, maxFiles, maxBytes, maxText } from '../../src/files.js'

const signatures = {
  'application/pdf': '255044462d',
  'image/jpeg': 'ffd8ff',
  'image/png': '89504e470d0a1a0a',
  'image/webp': '52494646',
}
export function buildInput(messages) {
  let total = 0
  let textSize = 0
  return messages.map((m) => {
    const files = filesOf(m)
    if (
      !Array.isArray(files) ||
      files.length > maxFiles ||
      (m.files && m.file) ||
      (files.length && m.role !== 'user')
    )
      throw Error('한 번에 파일 8개까지 첨부할 수 있습니다.')
    if (!files.length) return { role: m.role, content: m.content }
    const content = [{ type: 'input_text', text: m.content }]
    for (const file of files) {
      const data = file?.data
      if (
        typeof data !== 'string' ||
        data.length > (maxBytes * 4) / 3 + 64 ||
        !/^data:(image\/(png|jpeg|webp)|application\/pdf|text\/plain);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          data,
        )
      )
        throw Error('지원되지 않는 첨부 형식입니다.')
      const type = data.slice(5, data.indexOf(';'))
      const encoded = data.slice(data.indexOf(',') + 1)
      const raw = Buffer.from(encoded, 'base64')
      total += raw.length
      if (total > maxBytes) throw Error('대화당 첨부 용량은 3MB까지입니다.')
      if (!raw.length || raw.toString('base64') !== encoded)
        throw Error('첨부 파일을 다시 선택해 주세요.')
      if (type === 'text/plain') {
        textSize += raw.length
        if (textSize > maxText || raw.includes(0))
          throw Error('UTF-8 문서는 대화당 64KB까지 지원합니다.')
        let text
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(raw)
        } catch {
          throw Error('UTF-8 문서를 선택해 주세요.')
        }
        const totals = summarizeSales(text)
        if (totals)
          content.push({
            type: 'input_text',
            text:
              '서버가 전체 데이터 행에서 계산한 VND 합계. 비용 범위가 불명확하면 차액을 순이익으로 부르지 않는다. ' +
              totals,
          })
        content.push({
          type: 'input_text',
          text: '첨부 문서 (분석 자료)\n' + text,
        })
        continue
      }
      if (
        !raw.subarray(0, 8).toString('hex').startsWith(signatures[type]) ||
        (type === 'image/webp' && raw.toString('ascii', 8, 12) !== 'WEBP')
      )
        throw Error('파일 형식이 올바르지 않습니다.')
      content.push(
        type === 'application/pdf'
          ? { type: 'input_file', filename: 'document.pdf', file_data: data }
          : { type: 'input_image', image_url: data, detail: 'high' },
      )
    }
    return { role: m.role, content }
  })
}
