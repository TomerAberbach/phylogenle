import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: `e2e`,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  fullyParallel: true,
  workers: process.env.CI ? `100%` : undefined,
  use: {
    ...devices[`Desktop Chrome`],
    baseURL: BASE_URL,
    // The server renders UTC's today without the cookie, and a browser whose
    // today differs swaps the Puzzle after loading, remounting the guess box
    timezoneId: `UTC`,
    trace: `retain-on-failure`,
  },
  webServer: {
    command: `NODE_ENV=production node server.ts`,
    gracefulShutdown: { signal: `SIGTERM`, timeout: 5000 },
    url: BASE_URL,
    env: {
      PORT: String(PORT),
      APP_URL: BASE_URL,
      GAME_DATA_PATH: `e2e/fixtures/game.json`,
    },
  },
})
