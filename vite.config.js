import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'node:https'
import http from 'node:http'

// Dev-only Hive proxy: lets `npm run dev` reach Hive WITHOUT the key ever
// touching the browser bundle. The key comes from the HIVE_API_KEY
// environment variable (server-side, this process only). In production the
// same path is served by the here.now proxy route (public/.herenow/proxy.json).
//   HIVE_API_KEY=sk-... npm run dev
function hiveDevProxy() {
  return {
    name: 'hive-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/hive', (req, res, next) => {
        if (req.method !== 'POST' || !req.url?.includes('/chat/completions')) return next()
        const key = process.env.HIVE_API_KEY
        if (!key) {
          res.statusCode = 503
          res.setHeader('content-type', 'application/json')
          res.end(
            JSON.stringify({
              status_code: 503,
              message: 'HIVE_API_KEY is not set for the dev server. Start it like: HIVE_API_KEY=your-key npm run dev',
            }),
          )
          return
        }
        const base = (process.env.HIVE_BASE_URL || 'https://api-cdn.thehive.ai/api/v3').replace(/\/+$/, '')
        const target = new URL(base + '/chat/completions')
        const client = target.protocol === 'http:' ? http : https
        const upstream = client.request(
          target,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              accept: req.headers.accept || 'application/json',
              authorization: `Bearer ${key}`,
            },
          },
          (up) => {
            res.writeHead(up.statusCode || 502, {
              'content-type': up.headers['content-type'] || 'application/json',
              'cache-control': 'no-store',
            })
            up.pipe(res)
          },
        )
        upstream.on('error', () => {
          if (!res.headersSent) {
            res.statusCode = 502
            res.setHeader('content-type', 'application/json')
          }
          res.end(JSON.stringify({ status_code: 502, message: 'Dev proxy could not reach Hive.' }))
        })
        req.pipe(upstream)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), hiveDevProxy()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
})
