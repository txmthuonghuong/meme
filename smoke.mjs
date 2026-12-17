import chat from './netlify/functions/chat.mjs'
for (const [task, content] of [
  ['photos', 'Paris'],
  ['web', 'Search for the official NASA website and cite it'],
  ['draw', 'A blue circle'],
]) {
  const r = await chat(
    new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({ task, messages: [{ role: 'user', content }] }),
    }),
  )
  const d = await r.json()
  console.log(
    task,
    r.status,
    d.error,
    d.images?.length,
    d.sources?.length,
    d.image?.length,
  )
}
