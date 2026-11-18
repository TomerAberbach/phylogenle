import { expect, test } from '@playwright/test'
import { collectConsoleMessages } from './console.ts'

test(`the health check reports the app as up`, async ({ request }) => {
  const response = await request.get(`/healthz`)

  expect(response.status()).toBe(200)
  expect(await response.json()).toStrictEqual({ status: `up` })
})

test(`the home page shows the game's name`, async ({ page }) => {
  await page.goto(`/`)

  await expect(page.getByRole(`heading`, { name: `phylogenle` })).toBeVisible()
})

test(`an unknown path shows the not-found page`, async ({ page }) => {
  const response = await page.goto(`/nope`)

  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole(`heading`, { name: `Page not found` }),
  ).toBeVisible()
})

test(`pages set security headers`, async ({ request }) => {
  const response = await request.get(`/`)

  expect(response.headers()).toMatchObject({
    'x-content-type-options': `nosniff`,
    'x-frame-options': `SAMEORIGIN`,
    'referrer-policy': `no-referrer`,
  })
})

test(`every script on the page has the policy's nonce`, async ({ page }) => {
  const violations = collectConsoleMessages(page, message =>
    message.text().includes(`Content Security Policy`),
  )

  const response = await page.goto(`/`)
  const policy = response?.headers()[`content-security-policy`] ?? ``
  const nonce = /'nonce-(?<nonce>[^']+)'/u.exec(policy)?.groups?.nonce
  const scriptNonces = await page
    .locator(`script`)
    .evaluateAll(scripts => scripts.map(script => script.nonce))

  expect(nonce).toBeTruthy()
  expect(new Set(scriptNonces)).toStrictEqual(new Set([nonce]))
  expect(violations).toStrictEqual([])
})

test(`a post from another site is rejected`, async ({ request }) => {
  const response = await request.post(`/`, {
    headers: { origin: `https://evil.example`, 'sec-fetch-site': `cross-site` },
  })

  expect(response.status()).toBe(403)
  expect(await response.text()).toBe(`Cross-origin request rejected`)
})
