import { randomBytes } from 'node:crypto'
import { expect, test } from 'vitest'
import { decrypt, encrypt } from './game-data-file.server.ts'

const KEY = randomBytes(32).toString(`base64`)

test(`encrypted data decrypts to the original with the same key`, () => {
  const sealed = encrypt(`{"answers":[]}`, KEY)

  expect(decrypt(sealed, KEY)).toBe(`{"answers":[]}`)
})

test(`encrypted data doesn't contain its plaintext`, () => {
  const sealed = encrypt(`Owls`, KEY)

  expect(sealed.toString(`utf8`)).not.toContain(`Owls`)
})

test.each([
  {
    case: `a different key`,
    key: randomBytes(32).toString(`base64`),
    change: (sealed: Buffer) => sealed,
  },
  {
    case: `a changed byte`,
    key: KEY,
    change: (sealed: Buffer) => {
      const last = sealed.length - 1
      sealed.writeUInt8(sealed.readUInt8(last) ^ 1, last)
      return sealed
    },
  },
])(`decrypting with $case fails`, ({ key, change }) => {
  const sealed = change(encrypt(`Owls`, KEY))

  expect(() => decrypt(sealed, key)).toThrow(`can't be decrypted`)
})

test(`a key that isn't 32 bytes is refused`, () => {
  expect(() => encrypt(`Owls`, `c2hvcnQ=`)).toThrow(`32 bytes`)
})
