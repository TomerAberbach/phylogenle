import { PassThrough } from 'node:stream'
import { createReadableStreamFromReadable } from '@react-router/node'
import type { ReactElement } from 'react'
import { renderToPipeableStream } from 'react-dom/server'
import { ServerRouter } from 'react-router'
import type { EntryContext, RouterContextProvider } from 'react-router'
import { nonceContext } from './nonce.ts'

const handleRequest = async (
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: RouterContextProvider,
): Promise<Response> => {
  const nonce = loadContext.get(nonceContext)
  return streamHtml(
    <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
    { nonce, responseStatusCode, responseHeaders },
  )
}
export default handleRequest

/**
 * Streams the element's HTML once the shell renders. An error before then sets
 * the status to 500, and an error after it is logged
 */
const streamHtml = (
  element: ReactElement,
  {
    nonce,
    responseStatusCode,
    responseHeaders,
  }: {
    nonce: string
    responseStatusCode: number
    responseHeaders: Headers
  },
): Promise<Response> =>
  new Promise((resolve, reject) => {
    let shellRendered = false
    let statusCode = responseStatusCode

    const { pipe } = renderToPipeableStream(element, {
      nonce,
      onShellReady: () => {
        shellRendered = true
        const body = new PassThrough()
        responseHeaders.set(`Content-Type`, `text/html`)
        pipe(body)
        resolve(
          new Response(createReadableStreamFromReadable(body), {
            headers: responseHeaders,
            status: statusCode,
          }),
        )
      },
      onShellError: (error: unknown) => {
        reject(error instanceof Error ? error : new Error(String(error)))
      },
      onError: (error: unknown) => {
        statusCode = 500
        // React Router logs errors from the shell when the promise rejects
        if (shellRendered) {
          console.error(error)
        }
      },
    })
  })
