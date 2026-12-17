export const maxFiles = 8
export const maxBytes = 3 * 1024 * 1024
export const maxText = 64 * 1024
// Older IndexedDB conversations used a singular file property.
export function filesOf(message) {
  return message.files ?? (message.file ? [message.file] : [])
}
export function isImage(file) {
  return file.data.startsWith('data:image/')
}
export function sizeOf(file) {
  const encoded = file.data.slice(file.data.indexOf(',') + 1)
  return (
    (encoded.length * 3) / 4 -
    (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0)
  )
}
