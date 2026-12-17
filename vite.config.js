import { defineConfig, loadEnv } from 'vite'
import chat from './netlify/functions/chat.mjs'

export default defineConfig({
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
            req.headers['content-type'] !== 'application/json'
          ) {
            res.writeHead(400).end()
            return
          }
          const response = await chat(
            new Request('http://localhost/chat', {
              method: 'POST',
              body: req,
              duplex: 'half',
            }),
          )
          res
            .writeHead(response.status, { 'Content-Type': 'application/json' })
            .end(await response.text())
        })
      },
    },
  ],
})
