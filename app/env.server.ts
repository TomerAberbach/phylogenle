import { existsSync } from 'node:fs'

// Variables already set take precedence over `.env`
if (existsSync(`.env`)) {
  process.loadEnvFile()
}

const requireEnv = (name: string): string => {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Set ${name} in .env, as in .env.example`)
  }
  return value
}

// True only under `pnpm dev`, which serves the app through Vite
export const isDevelopment = (): boolean =>
  process.env.NODE_ENV === `development`

export const isServedOverHttps = (): boolean =>
  new URL(requireEnv(`APP_URL`)).protocol === `https:`
