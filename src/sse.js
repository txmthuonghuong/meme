// Keep incomplete lines between network chunks, including split CRLF boundaries.
export function events(emit) {
  let tail = '',
    data = []
  return (chunk) => {
    const lines = (tail + chunk).split('\n')
    tail = lines.pop()
    for (let line of lines) {
      if (line.endsWith('\r')) line = line.slice(0, -1)
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
      if (line === '' && data.length) {
        const value = data.join('\n')
        data = []
        if (value !== '[DONE]') emit(JSON.parse(value))
      }
    }
  }
}
