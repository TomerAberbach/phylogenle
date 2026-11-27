import { gunzipSync } from 'node:zlib'
import { expect, test } from 'vitest'
import {
  respondWithSerializedJson,
  serializeJson,
} from './serialized-json.server.ts'

const VALUE = [[`Owls`, 1]]

test(`a client that accepts gzip gets the JSON gzipped`, async () => {
  const request = new Request(`http://localhost`, {
    headers: { 'accept-encoding': `gzip, br` },
  })

  const response = respondWithSerializedJson(request, serializeJson(VALUE))

  expect(response.headers.get(`content-encoding`)).toBe(`gzip`)
  const body = gunzipSync(await response.bytes()).toString()
  expect(JSON.parse(body)).toStrictEqual(VALUE)
})

test(`a client that doesn't accept gzip gets the JSON plain`, async () => {
  const request = new Request(`http://localhost`)

  const response = respondWithSerializedJson(request, serializeJson(VALUE))

  expect(response.headers.has(`content-encoding`)).toBe(false)
  await expect(response.json()).resolves.toStrictEqual(VALUE)
})
