import compression from 'compression'
import express from 'express'
import type { Express, RequestHandler } from 'express'
import { isDevelopment, isServedOverHttps } from './app/env.server.ts'
import { logRequests } from './server/logging.ts'
import { limitRequestsPerIp } from './server/rate-limit.ts'
import {
  rejectCrossOriginRequests,
  setContentSecurityPolicy,
  setSecurityHeaders,
} from './server/security.ts'

const PORT = Number.parseInt(process.env.PORT ?? `3000`, 10)
const BUILD_PATH = `./build/server/index.js`
const IS_DEVELOPMENT = isDevelopment()
const IS_SERVED_OVER_HTTPS = isServedOverHttps()

// Each serves its assets and returns the app's request handler
const serveDevelopmentApp = async (
  server: Express,
): Promise<RequestHandler> => {
  const vite = await import(`vite`)
  const viteDevServer = await vite.createServer({
    server: { middlewareMode: true },
  })
  server.use(viteDevServer.middlewares)
  return async (req, res, next) => {
    try {
      const { app } = (await viteDevServer.ssrLoadModule(
        `./server/app.ts`,
      )) as { app: RequestHandler }
      await app(req, res, next)
    } catch (error) {
      if (error instanceof Error) {
        viteDevServer.ssrFixStacktrace(error)
      }
      next(error)
    }
  }
}

const serveProductionApp = async (server: Express): Promise<RequestHandler> => {
  server.use(
    `/assets`,
    express.static(`build/client/assets`, { immutable: true, maxAge: `1y` }),
  )
  server.use(express.static(`build/client`, { maxAge: `1h` }))
  const { app } = (await import(BUILD_PATH)) as { app: RequestHandler }
  return app
}

const server = express()
server.disable(`x-powered-by`)
// The server listens over plain HTTP, so an HTTPS app URL means a proxy ends
// TLS in front of it. Fly.io's proxy is the only hop
if (IS_SERVED_OVER_HTTPS) {
  server.set(`trust proxy`, 1)
}
server.use(compression())
server.use(setSecurityHeaders({ isServedOverHttps: IS_SERVED_OVER_HTTPS }))
const app = IS_DEVELOPMENT
  ? await serveDevelopmentApp(server)
  : await serveProductionApp(server)
// React Router needs every page's nonce, the health check's included
server.use(
  setContentSecurityPolicy({
    isDevelopment: IS_DEVELOPMENT,
    isServedOverHttps: IS_SERVED_OVER_HTTPS,
  }),
)
// Fly.io's health checks skip logging and rate limits
server.get(`/healthz`, app)
server.use(
  logRequests,
  rejectCrossOriginRequests,
  limitRequestsPerIp(1000),
  app,
)
server.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`)
})
