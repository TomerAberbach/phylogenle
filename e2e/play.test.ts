import { devices, expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The fixture data's only Answer is owls
test(`a player closes in on the answer and copies the share text`, async ({
  page,
  context,
}) => {
  // Like a desktop browser without a share sheet, so Share copies
  await page.addInitScript(() => {
    // eslint-disable-next-line node/no-unsupported-features/node-builtins -- Runs in the browser
    Reflect.deleteProperty(Navigator.prototype, `canShare`)
  })
  await context.grantPermissions([`clipboard-read`, `clipboard-write`])
  await page.goto(`/`)

  await guess(page, `Croc`, `Crocodiles`)

  await expect(page.getByText(`250 Mya`).first()).toBeVisible()
  await expect(page.getByText(`Mystery clade`, { exact: true })).toBeVisible()
  await expect(
    page.getByRole(`region`, { name: `Closest relative so far` }),
  ).toContainText(`split 250 Mya? Mystery cladeAn archosaur`)

  await guess(page, `Strig`, `Strigiformes`)

  const result = page.getByRole(`region`, { name: `Result` })
  await expect(result).toContainText(`Solved in 2 guesses`)
  await expect(result).toContainText(`Order Strigiformes`)
  await expect(
    result.getByRole(`link`, { name: `Owls, on Wikipedia` }),
  ).toHaveAttribute(`href`, `https://en.wikipedia.org/wiki/Owl`)

  await result.getByRole(`button`, { name: `Share` }).click()

  await expect(page.getByText(`Copied to clipboard`)).toBeVisible()
  const copied = await page.evaluate(() =>
    // eslint-disable-next-line node/no-unsupported-features/node-builtins -- Runs in the browser
    navigator.clipboard.readText(),
  )
  expect(copied).toMatch(/^Phylogenle #\d+ · 2 guesses\n250 → ✅$/u)
})

test(`a guess made earlier is still there after a reload`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)
  await expect(page.getByText(`64 Mya`).first()).toBeVisible()

  await page.reload()

  await expect(page.getByText(`64 Mya`).first()).toBeVisible()
})

test(`with few guesses, the tree's rows fill it, so a guess's card has room for two lines`, async ({
  page,
}) => {
  await page.goto(`/`)

  await guess(page, `Parr`, `Parrots`)

  const card = page.getByRole(`button`, { name: /^Parrots, split/u })
  // Taller than the shortest row, where the card's name takes one line
  expect((await card.boundingBox())?.height).toBeGreaterThan(34)
})

test(`tapping a guess in the tree shows when it split from the answer`, async ({
  page,
}) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)

  await page.getByRole(`button`, { name: /^Parrots, split/u }).click()

  await expect(page.getByRole(`dialog`, { name: `Parrots` })).toContainText(
    `Split from the mystery clade 64 Mya`,
  )
})

test(`the first and third counted guesses each reveal a hint about the answer`, async ({
  page,
}) => {
  await page.goto(`/`)
  const card = page.getByRole(`region`, { name: `Closest relative so far` })

  await guess(page, `Flow`, `Flowering plants`)
  await expect(card).toContainText(`Hint 1 of 5: Mostly nocturnal hunters.`)
  const hints = page.getByRole(`dialog`, {
    name: `Hints about the mystery clade`,
  })
  await card
    .getByRole(`button`, { name: `Hint 1 of 5, show all hints` })
    .click()
  await expect(hints).toContainText(`Next hint after guess 3`)
  await page.keyboard.press(`Escape`)
  await guess(page, `Croc`, `Crocodiles`)
  await expect(page.getByText(`250 Mya`).first()).toBeVisible()
  await expect(card).toContainText(`Hint 1 of 5`)
  await guess(page, `Parr`, `Parrots`)

  await expect(card).toContainText(
    `Hint 2 of 5: Large forward-facing eyes and soft feathers.`,
  )
  await card
    .getByRole(`button`, { name: `Hint 2 of 5, show all hints` })
    .click()
  await expect(hints).toContainText(`Mostly nocturnal hunters.`)
  await expect(hints).toContainText(`Next hint after guess 5`)
})

test(`a guess that shares no named group with the answer still gets ideas`, async ({
  page,
}) => {
  await page.goto(`/`)

  await guess(page, `Flow`, `Flowering plants`)

  await expect(page.getByRole(`list`, { name: `Ideas` })).toBeVisible()
})

test(`a vertical column name shows only while its column has room`, async ({
  page,
}) => {
  // Taller than wide, which vertical text could measure by mistake
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/`)

  await guess(page, `Flow`, `Flowering plants`)

  const name = page
    .getByText(`Cenozoic`, { exact: true })
    .and(page.locator(`[style*="vertical-rl"]`))
  await expect(name).toHaveCount(1)
  await expect(name).toHaveCSS(`font-size`, `0px`)
})

test(`a guess idea makes a guess and drops out of the ideas`, async ({
  page,
}) => {
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)
  await expect(page.getByRole(`list`, { name: `Ideas` })).toBeVisible()
  const idea = page
    .getByRole(`listitem`)
    .getByRole(`button`, { name: `Parrots`, exact: true })

  await idea.click()

  await expect(
    page.getByRole(`button`, { name: /^Parrots, split/u }),
  ).toBeVisible()
  await expect(idea).toHaveCount(0)
})

test(`a clade matching by its name and an alias shows up once`, async ({
  page,
}) => {
  await page.goto(`/`)

  await typeInGuessBox(page, `Owl`)

  await expect(page.getByRole(`option`)).toHaveText([`Owls`])
})

test(`while a guess is placed, the row above the box names it`, async ({
  page,
}) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)
  await expect(page.getByText(`64 Mya`).first()).toBeVisible()
  const { promise: released, resolve: release } =
    Promise.withResolvers<undefined>()
  await page.route(`**/api/puzzles/**`, async route => {
    await released
    await route.continue()
  })

  await guess(page, `Croc`, `Crocodiles`)

  await expect(page.getByRole(`status`)).toHaveText(`Placing Crocodiles…`)
  release(undefined)
  await expect(page.getByRole(`status`)).toContainText(
    `Crocodiles aren’t closer, so it’s free.`,
  )
})

test(`a guessed clade drops out of the matching names`, async ({ page }) => {
  await page.goto(`/`)
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })
  await guess(page, `Parr`, `Parrots`)
  await expect(page.getByText(`64 Mya`).first()).toBeVisible()

  await guessBox.fill(`Parr`)

  await expect(page.getByRole(`option`)).toHaveCount(0)
  await expect(page.getByRole(`status`)).toHaveText(
    `You’ve already guessed Parrots.`,
  )
})

test(`a guess no closer than an earlier miss joins the tree but doesn't count`, async ({
  page,
}) => {
  await page.goto(`/`)
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })
  await guess(page, `Parr`, `Parrots`)
  await expect(page.getByText(`64 Mya`).first()).toBeVisible()

  await guess(page, `Croc`, `Crocodiles`)

  await expect(page.getByRole(`status`)).toHaveText(
    `Crocodiles aren’t closer, so it’s free.`,
  )
  await expect(
    page.getByRole(`button`, {
      name: `Crocodiles, split 250 million years ago`,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole(`region`, { name: `Closest relative so far` }),
  ).toContainText(`1 guess · 1 free`)
  await expect(guessBox).toHaveValue(``)
})

test(`in hard mode, guesses get clues and ideas but no hints`, async ({
  page,
}) => {
  await page.goto(`/`)
  await page.getByRole(`button`, { name: `Settings` }).click()
  // The switch's input is visually hidden, so the click goes to its label
  await page.getByText(`Hard mode`, { exact: true }).click()
  await expect(page.getByRole(`switch`, { name: `Hard mode` })).toBeChecked()
  await page.keyboard.press(`Escape`)

  await guess(page, `Croc`, `Crocodiles`)

  const card = page.getByRole(`region`, { name: `Closest relative so far` })
  await expect(card).toContainText(`Not a crocodile`)
  await expect(page.getByRole(`list`, { name: `Ideas` })).toBeVisible()
  await expect(card).not.toContainText(`Hint`)
})

test(`a puzzle after anyone's today isn't served`, async ({ request }) => {
  const response = await request.get(`/api/puzzles/100000`)

  expect(response.status()).toBe(404)
})

test(`a puzzle that fails to load can be tried again`, async ({ page }) => {
  await page.route(`**/api/puzzles/**`, route => route.abort())
  await page.goto(`/`)
  await expect(
    page.getByRole(`heading`, { name: `Today’s puzzle is a missing link` }),
  ).toBeVisible()

  await page.unroute(`**/api/puzzles/**`)
  await page.getByRole(`button`, { name: `Try again` }).click()

  await expect(
    page.getByRole(`heading`, { name: /^Clade #\d+/u }),
  ).toBeVisible()
})

test(`text typed before the names load matches once they do`, async ({
  page,
}) => {
  const namesMayLoad = Promise.withResolvers<null>()
  await page.route(`**/api/names`, async route => {
    await namesMayLoad.promise
    await route.continue()
  })
  await page.goto(`/`)
  const box = page.getByRole(`textbox`, { name: `Guess a clade` })

  // Typing before hydration is lost
  await expect(async () => {
    await box.fill(``)
    await box.fill(`Croc`)
    await expect(page.getByText(`Loading names…`)).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(page.getByText(`No clade called`)).toBeHidden()
  namesMayLoad.resolve(null)

  await expect(page.getByRole(`option`, { name: `Crocodiles` })).toBeVisible()
})

test(`names that fail to load can be loaded again`, async ({ page }) => {
  await page.route(`**/api/names`, route => route.abort())
  await page.goto(`/`)
  const box = page.getByRole(`textbox`, { name: `Guess a clade` })
  await expect(async () => {
    await box.fill(``)
    await box.fill(`Croc`)
    await expect(page.getByText(`Couldn’t load the names.`)).toBeVisible({
      timeout: 6000,
    })
  }).toPass()

  await page.unroute(`**/api/names`)
  await page.getByRole(`button`, { name: `Try again` }).click()

  await expect(box).toBeFocused()
  await expect(page.getByRole(`option`, { name: `Crocodiles` })).toBeVisible()
})

test(`names load by themselves after one failure`, async ({ page }) => {
  await page.route(`**/api/names`, route => route.abort(), { times: 1 })
  await page.goto(`/`)
  const box = page.getByRole(`textbox`, { name: `Guess a clade` })

  await expect(async () => {
    await box.fill(``)
    await box.fill(`Croc`)
    await expect(page.getByRole(`option`, { name: `Crocodiles` })).toBeVisible({
      timeout: 2000,
    })
  }).toPass()
})

test(`after a guess, the server renders the puzzle with it`, async ({
  page,
}) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)
  await expect(page.getByText(`64 Mya`).first()).toBeVisible()

  // Shares the page's cookies
  const html = await (await page.request.get(`/`)).text()

  expect(html).toContain(`Closest relative so far`)
  expect(html).not.toContain(`Growing the tree`)
})

test(`a name in a clue opens its explanation`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)

  await page.getByRole(`button`, { name: `archosaur` }).first().click()

  await expect(page.getByRole(`dialog`, { name: `Archosaurs` })).toContainText(
    `Crocodiles, birds, and their closest relatives.`,
  )
})

test(`resting the pointer on a name explains it without taking the focus`, async ({
  page,
}) => {
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)
  const box = page.getByRole(`textbox`, { name: `Guess a clade` })
  await box.focus()
  const explanation = page.getByText(
    `Crocodiles, birds, and their closest relatives.`,
  )

  await page.getByRole(`button`, { name: `archosaur` }).first().hover()

  await expect(explanation).toBeVisible()
  await expect(box).toBeFocused()
  await page.mouse.move(0, 0)
  await expect(explanation).toBeHidden()
})

test(`an explanation near the bottom of the screen opens above its name at once`, async ({
  page,
}) => {
  // A short popover fits below the name, and a whole explanation doesn't
  await page.setViewportSize({ width: 1280, height: 1000 })
  const mayLoad = Promise.withResolvers<null>()
  await page.route(`**/api/clades/**`, async route => {
    await mayLoad.promise
    await route.continue()
  })
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)
  await guess(page, `Flow`, `Flowering plants`)
  const name = page
    .getByRole(`status`)
    .getByRole(`button`, { name: `Flowering plants` })

  await name.hover()

  const loading = page.getByText(`Loading…`)
  await expect(loading).toBeVisible()
  const loadingBox = (await loading.boundingBox())!
  expect(loadingBox.y).toBeLessThan((await name.boundingBox())!.y)
  mayLoad.resolve(null)
  await expect(loading).toBeHidden()
})

test(`the card says what the mystery clade isn't, as one member`, async ({
  page,
}) => {
  await page.goto(`/`)

  await guess(page, `Croc`, `Crocodiles`)

  await expect(
    page.getByRole(`region`, { name: `Closest relative so far` }),
  ).toContainText(`Not a crocodile`)
})

test(`a new closest guess is announced though its card shows it`, async ({
  page,
}) => {
  await page.goto(`/`)

  await guess(page, `Parr`, `Parrots`)

  await expect(page.getByRole(`status`)).toHaveText(
    `Parrots, 64 Mya, your closest yet`,
  )
})

test(`an explanation links to its Wikipedia article`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)

  await page.getByRole(`button`, { name: /^Parrots, split/u }).click()

  await expect(page.getByRole(`link`, { name: `Wikipedia` })).toHaveAttribute(
    `href`,
    `https://en.wikipedia.org/wiki/Parrot`,
  )
})

test(`Escape closes an explanation the pointer opened`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)
  const explanation = page.getByText(
    `Crocodiles, birds, and their closest relatives.`,
  )
  await page.getByRole(`button`, { name: `archosaur` }).first().hover()
  await expect(explanation).toBeVisible()

  await page.keyboard.press(`Escape`)

  await expect(explanation).toBeHidden()
})

test(`an explanation that fails to load can be loaded again`, async ({
  page,
}) => {
  await page.route(`**/api/clades/**`, route => route.abort())
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)
  await page.getByRole(`button`, { name: `archosaur` }).first().click()
  const dialog = page.getByRole(`dialog`, { name: `Archosaurs` })
  await expect(dialog).toContainText(`Couldn’t load this.`)

  await page.unroute(`**/api/clades/**`)
  await dialog.getByRole(`button`, { name: `Try again` }).click()

  await expect(dialog).toContainText(`Crocodiles, birds`)
})

test(`a matching name shows a few words about its clade`, async ({ page }) => {
  await page.goto(`/`)

  await typeInGuessBox(page, `Croc`)

  await expect(page.getByRole(`option`, { name: `Crocodiles` })).toContainText(
    `armored river reptiles`,
  )
})

test(`on a touch screen, a name opens its explanation in a sheet that closes`, async ({
  browser,
}) => {
  const context = await browser.newContext({
    ...devices[`Pixel 7`],
    timezoneId: `UTC`,
  })
  const page = await context.newPage()
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)

  await page.getByRole(`button`, { name: `archosaur` }).first().tap()

  const sheet = page.getByRole(`dialog`, { name: `Archosaurs` })
  await expect(sheet).toContainText(
    `Crocodiles, birds, and their closest relatives.`,
  )
  await sheet.getByRole(`button`, { name: `Close` }).first().tap()
  await expect(sheet).toBeHidden()
  await context.close()
})

test(`tapping a guess in the tree explains it`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Parr`, `Parrots`)

  await page.getByRole(`button`, { name: /^Parrots, split/u }).click()

  await expect(page.getByRole(`dialog`, { name: `Parrots` })).toContainText(
    `Bright birds that can mimic speech.`,
  )
})

test(`a guess idea shows a few words about its clade`, async ({ page }) => {
  await page.goto(`/`)
  await guess(page, `Croc`, `Crocodiles`)

  await expect(
    page
      .getByRole(`listitem`)
      .getByRole(`button`, { name: `Parrots`, exact: true }),
  ).toHaveAccessibleDescription(`macaws, parakeets`)
})

test(`a clade outside the game has no explanation`, async ({ request }) => {
  const response = await request.get(`/api/clades/999`)

  expect(response.status()).toBe(404)
})

/** Types into the guess box and picks the matching name */
const guess = async (
  page: Page,
  typed: string,
  name: string,
): Promise<void> => {
  await typeInGuessBox(page, typed)
  await page.getByRole(`option`, { name }).click()
}

/**
 * Types into the guess box until the matching names show. Text typed before
 * the page hydrates is lost, and the names load after it
 */
const typeInGuessBox = async (page: Page, typed: string): Promise<void> => {
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })
  await expect(async () => {
    await guessBox.fill(typed)
    await expect(page.getByRole(`option`).first()).toBeVisible({
      timeout: 1000,
    })
  }).toPass()
}
