import katex from 'katex'

export default function math(md, options) {
  md.inline.ruler.before('escape', 'formula', (state, silent) => {
    const { src, pos } = state
    if (src[pos] !== '$') return false
    const marker = src[pos + 1] === '$' ? '$$' : '$'
    const start = pos + marker.length
    if (marker === '$' && /\s/.test(src[start])) return false
    let end = src.indexOf(marker, start)
    while (end > start && src[end - 1] === '\\')
      end = src.indexOf(marker, end + 1)
    if (end <= start || end + marker.length > state.posMax) return false
    if (marker === '$' && (/\s/.test(src[end - 1]) || /\d/.test(src[end + 1])))
      return false
    if (!silent) {
      const token = state.push('formula', '', 0)
      token.markup = marker
      token.content = src.slice(start, end).trim()
    }
    state.pos = end + marker.length
    return true
  })
  md.renderer.rules.formula = (tokens, index) => {
    const token = tokens[index]
    try {
      return katex.renderToString(token.content, {
        ...options,
        displayMode: token.markup === '$$',
        throwOnError: false,
      })
    } catch {
      return md.utils.escapeHtml(token.content)
    }
  }
}
