import { defineConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default defineConfig({
  resolve: viteConfig.resolve,
  test: {
    include: [`{app,server,scripts,test}/**/*.test.ts`],
  },
})
