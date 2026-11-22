import { expect, test } from '@playwright/test'
import type { Response } from '@playwright/test'
import { TIME_ZONE_SCRIPT } from '../app/player/time-zone-cookie.ts'

test(`the health check reports the app as up`, async ({ request }) => {
  const response = await request.get(`/healthz`)

  expect(response.status()).toBe(200)
  expect(await response.json()).toStrictEqual({ status: `up` })
})

test(`a past puzzle shows its date and links to today's`, async ({ page }) => {
  await page.goto(`/?puzzle=1`)
  await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(
    `Clade #1 · Wednesday, Nov 18`,
  )

  await page.getByRole(`link`, { name: `Today’s puzzle` }).click()

  await expect(page.getByRole(`heading`, { level: 1 })).not.toHaveText(
    /^Clade #1 /u,
  )
  await expect(page.getByRole(`link`, { name: `Today’s puzzle` })).toHaveCount(
    0,
  )
})

test(`an unknown path shows the not-found page`, async ({ page }) => {
  const response = await page.goto(`/nope`)

  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole(`heading`, { name: `This branch leads nowhere` }),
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

test(`every script on the page but the time zone script has the policy's nonce`, async ({
  page,
}) => {
  const response = await page.goto(`/`)
  const policy = response?.headers()[`content-security-policy`] ?? ``
  const nonce = /'nonce-(?<nonce>[^']+)'/u.exec(policy)?.groups?.nonce
  const scriptNonces = await page
    .locator(`script`)
    .evaluateAll(
      (scripts, timeZoneScript) =>
        scripts
          .filter(script => script.textContent !== timeZoneScript)
          .map(script => script.nonce),
      TIME_ZONE_SCRIPT,
    )

  expect(nonce).toBeTruthy()
  expect(new Set(scriptNonces)).toStrictEqual(new Set([nonce]))
  const violations = (await page.consoleMessages())
    .map(message => message.text())
    .filter(text => text.includes(`Content Security Policy`))
  expect(violations).toStrictEqual([])
})

test(`a first visit on another day than UTC's shows the player's today`, async ({
  browser,
}) => {
  // Samoa's day differs from UTC's before 11:00 UTC, and Kiritimati's after
  const timeZone =
    new Date().getUTCHours() < 11 ? `Pacific/Pago_Pago` : `Pacific/Kiritimati`
  const context = await browser.newContext({ timezoneId: timeZone })
  const page = await context.newPage()
  const today = new Intl.DateTimeFormat(`en-US`, {
    weekday: `long`,
    month: `short`,
    day: `numeric`,
    timeZone,
  }).format()

  const documents: Response[] = []
  page.on(`response`, response => {
    if (response.request().resourceType() === `document`) {
      documents.push(response)
    }
  })

  await page.goto(`/`)
  await page.waitForLoadState(`networkidle`)

  // The first render is UTC's day, and the reload renders the player's
  expect(documents).toHaveLength(2)
  expect(await documents.at(-1)!.text()).toContain(today)
  await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(
    new RegExp(` · ${today}$`, `u`),
  )
  await context.close()
})
