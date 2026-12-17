import { defineConfig, loadEnv } from 'vite'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import chat from './netlify/functions/chat.mjs'

const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env
const host =
  CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
    ? CODESPACE_NAME + '-5173.' + GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
    : null

export default defineConfig({
  server: { allowedHosts: host ? [host] : [] },

  plugins: [
    {
      name: 'local-chat',
      configureServer(server) {
        process.env.OPENAI_API_KEY ||= loadEnv(
          server.config.mode,
          process.cwd(),
          'OPENAI_API_KEY',
        ).OPENAI_API_KEY
        server.middlewares.use('/.netlify/functions/chat', async (req, res) => {
          if (
            req.method !== 'POST' ||
            req.headers['content-type']?.split(';')[0] !== 'application/json'
          ) {
            res.writeHead(400).end()
            return
          }
          const abort = new AbortController()
          res.once('close', () => {
            if (!res.writableFinished) abort.abort()
          })
          try {
            const response = await chat(
              new Request('http://localhost/chat', {
                method: 'POST',
                body: req,
                duplex: 'half',
                signal: abort.signal,
              }),
            )
            res.writeHead(response.status, Object.fromEntries(response.headers))
            res.flushHeaders()
            await pipeline(Readable.fromWeb(response.body), res)
          } catch {
            if (!res.headersSent)
              res
                .writeHead(502, { 'Content-Type': 'application/json' })
                .end(JSON.stringify({ message: '로컬 API 연결 오류입니다.' }))
            else res.destroy()
          }
        })
      },
    },
  ],
})
