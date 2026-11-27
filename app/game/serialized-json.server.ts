import { gzipSync } from 'node:zlib'

/** Serializes a value and compresses it */
export const serializeJson = (value: unknown): SerializedJson => {
  const plain = JSON.stringify(value)
  return { plain, gzipped: new Uint8Array(gzipSync(plain)) }
}

/**
 * Cacheable, since it changes only with the game's data. Sent gzipped when the
 * client accepts it, so no request compresses it again
 */
export const respondWithSerializedJson = (
  request: Request,
  { plain, gzipped }: SerializedJson,
): Response => {
  const headers = {
    'content-type': `application/json`,
    'cache-control': `public, max-age=3600`,
    vary: `accept-encoding`,
  }
  return /\bgzip\b/u.test(request.headers.get(`accept-encoding`) ?? ``)
    ? new Response(gzipped, {
        headers: { ...headers, 'content-encoding': `gzip` },
      })
    : new Response(plain, { headers })
}

export type SerializedJson = { plain: string; gzipped: Uint8Array<ArrayBuffer> }
