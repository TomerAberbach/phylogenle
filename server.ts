import compression from 'compression'
import express from 'express'
import type { Express, RequestHandler } from 'express'
import { redirectToOrigin } from './server/canonical-origin.ts'
import { APP_URL, IS_DEVELOPMENT, IS_SERVED_OVER_HTTPS } from './server/env.ts'
import { logRequests } from './server/logging.ts'
import { limitRequestsPerIp } from './server/rate-limit.ts'
import {
  setContentSecurityPolicy,
  setSecurityHeaders,
} from './server/security.ts'

/** Each serves its assets and returns the app's request handler */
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
  server.use(
    express.static(`build/client`, {
      maxAge: `1h`,
      // Lets other sites show the link preview's image and the icons
      setHeaders: res => {
        res.setHeader(`Cross-Origin-Resource-Policy`, `cross-origin`)
      },
    }),
  )
  const { app } = (await import(BUILD_PATH)) as { app: RequestHandler }
  return app
}

const BUILD_PATH = `./build/server/index.js`

const PORT = Number.parseInt(process.env.PORT ?? `3000`, 10)

const server = express()
server.disable(`x-powered-by`)
// Fly.io's proxy is the only hop in front of the server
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
server.use(logRequests)
server.use(limitRequestsPerIp())
if (IS_SERVED_OVER_HTTPS) {
  server.use(redirectToOrigin(APP_URL))
}
server.use(app)
server.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`)
})
