import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import type { GameData } from './game.ts'

export const readGameData = (path: string): GameData =>
  readJsonFile(path) as GameData

export const writeGameData = (path: string, data: GameData): void => {
  writeJsonFile(path, data)
}

/** Reads JSON from the file, decrypting it when its name ends in `.enc` */
export const readJsonFile = (path: string): unknown => {
  const file = readFileSync(path)
  return JSON.parse(
    isEncrypted(path) ? decrypt(file, requireKey()) : file.toString(`utf8`),
  )
}

/** Writes JSON to the file, encrypting it when its name ends in `.enc` */
export const writeJsonFile = (path: string, value: unknown): void => {
  const json = `${JSON.stringify(value)}\n`
  writeFileSync(path, isEncrypted(path) ? encrypt(json, requireKey()) : json)
}

/**
 * A file whose name ends in `.enc` is encrypted with the GAME_DATA_KEY
 * environment variable. Any other is plain JSON, such as a test fixture
 */
const isEncrypted = (path: string) => path.endsWith(`.enc`)

const requireKey = (): string => {
  const key = process.env.GAME_DATA_KEY
  if (!key) {
    throw new Error(
      `Set GAME_DATA_KEY to read or write the encrypted data. Locally, put it in .env`,
    )
  }
  return key
}

/**
 * Encrypts with AES-256-GCM, so a changed file fails to decrypt. The result is
 * the IV, the authentication tag, and the ciphertext, in that order. The key
 * is 32 bytes in base64
 */
export const encrypt = (plaintext: string, key: string): Buffer => {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(`aes-256-gcm`, readKey(key), iv)
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, `utf8`),
    cipher.final(),
  ])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext])
}

/**
 * Decrypts what `encrypt` sealed, throwing the same error, whatever the Node
 * version, when the key is wrong or the sealed bytes changed
 */
export const decrypt = (sealed: Buffer, key: string): string => {
  const decipher = createDecipheriv(
    `aes-256-gcm`,
    readKey(key),
    sealed.subarray(0, IV_LENGTH),
  )
  decipher.setAuthTag(sealed.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH))
  const plaintext = decipher.update(sealed.subarray(IV_LENGTH + TAG_LENGTH))
  try {
    return Buffer.concat([plaintext, decipher.final()]).toString(`utf8`)
  } catch {
    // Node words this failure differently from one version to the next
    throw new Error(
      `The game data can't be decrypted: GAME_DATA_KEY is wrong, or the file changed`,
    )
  }
}

const readKey = (key: string): Buffer => {
  const bytes = Buffer.from(key, `base64`)
  if (bytes.length !== 32) {
    throw new Error(`GAME_DATA_KEY must be 32 bytes in base64`)
  }
  return bytes
}

const IV_LENGTH = 12
const TAG_LENGTH = 16
