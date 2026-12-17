import { examples } from './business'
import { el } from './render'

export const unfinished = (text) =>
  /\[\s*(?:업종|상품명|브랜드명|제품·서비스|원문)\s*\]/.test(text)

export function setupCards(input, send) {
  const topic = document.querySelector('#topic')
  const field = document.querySelector('#subject')
  const begin = document.querySelector('#begin')
  let selected
  function ask(value) {
    const [, mode, prompt] = selected
    const question = prompt.replace(/\[[^\]]+\]/, () => value)
    if (unfinished(question)) return
    topic.close()
    send(question, mode)
  }
  document.querySelector('#dismiss').onclick = () => topic.close()
  field.oninput = () => {
    begin.disabled = !field.value.trim() || unfinished(field.value)
  }
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      begin.click()
    }
  }
  begin.onclick = () => ask(field.value.trim())
  examples.forEach((item, i) => {
    const [title, , prompt] = item
    const b = el('button')
    b.append(el('small', '0' + (i + 1) + '.'), el('strong', title), el('span'))
    b.onclick = () => {
      selected = item
      const value = input.value.trim()
      if (!unfinished(prompt) || (value && !unfinished(value)))
        return ask(value)
      document.querySelector('#topic-title').textContent = title
      document.querySelector('#subject-label').textContent = [
        '분석할 제품이나 서비스',
        '비교할 업종이나 브랜드',
        '베트남에 출시할 제품이나 서비스',
        '번역할 한국어 또는 베트남어 원문',
      ][i]
      field.placeholder = [
        '예: 스페셜티 커피',
        '예: 화장품 편집숍',
        '예: 한국산 저당 음료',
        '계약 조건이나 이메일을 붙여 넣으세요',
      ][i]
      field.value = ''
      field.oninput()
      topic.showModal()
      field.focus()
    }
    document.querySelector('#examples').append(b)
  })
}
