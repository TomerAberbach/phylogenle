import tailwindcss from '@tailwindcss/vite'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default defineConfig({
  // React Router's plugin is left out, because Vitest renders components alone
  plugins: [tailwindcss()],
  resolve: viteConfig.resolve,
  test: {
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    projects: [
      {
        extends: true,
        test: {
          name: `node`,
          include: [`{app,server,scripts,test}/**/*.test.ts`],
        },
      },
      {
        extends: true,
        test: {
          name: `browser`,
          include: [`app/**/*.test.tsx`],
          setupFiles: [`test/browser-setup.ts`],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: `chromium` }],
          },
        },
      },
    ],
  },
})
