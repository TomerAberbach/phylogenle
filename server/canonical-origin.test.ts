import { request } from 'node:http'
import { expect, test } from 'vitest'
import { serve } from '../test/http.ts'
import { redirectToOrigin } from './canonical-origin.ts'

test(`another host redirects to the same path and query on the origin`, async () => {
  const url = await serve(redirectToOrigin(`https://example.com`))

  const response = await requestWithHost(
    new URL(`/about?puzzle=1`, url),
    `www.example.com`,
  )

  expect(response).toStrictEqual({
    status: 308,
    location: `https://example.com/about?puzzle=1`,
  })
})

test(`the origin's host serves the request`, async () => {
  const url = await serve(redirectToOrigin(`https://example.com`))

  const response = await requestWithHost(url, `example.com`)

  expect(response.status).toBe(200)
})

test(`a forwarded host on a request to the origin's host doesn't redirect it`, async () => {
  const url = await serve((req, _res, next) => {
    req.app.set(`trust proxy`, 1)
    next()
  }, redirectToOrigin(`https://example.com`))

  const response = await requestWithHost(url, `example.com`, {
    'x-forwarded-host': `proxy.example`,
  })

  expect(response.status).toBe(200)
})

/** Requests the path with a `Host` header, which `fetch` can't set */
const requestWithHost = async (
  url: URL,
  host: string,
  headers: Record<string, string> = {},
) =>
  new Promise<{ status?: number; location?: string }>((resolve, reject) => {
    request(url, { headers: { ...headers, host } }, response => {
      response.resume()
      resolve({
        status: response.statusCode,
        location: response.headers.location,
      })
    })
      .on(`error`, reject)
      .end()
  })
