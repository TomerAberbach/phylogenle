import { expect, test } from '@playwright/test'

// The fixture data's only Answer is owls
test(`a player closes in on the answer and copies the share text`, async ({
  page,
}) => {
  await page.goto(`/`)
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })

  await guessBox.fill(`Croc`)
  await page.getByRole(`option`, { name: `Crocodiles` }).click()

  await expect(page.getByText(`250 mya`).first()).toBeVisible()
  await expect(page.getByText(`today’s clade`)).toBeVisible()

  await guessBox.fill(`Strig`)
  await page.getByRole(`option`, { name: `Strigiformes` }).click()

  await expect(page.getByText(`It was`)).toContainText(`Owls`)
  await expect(page.getByText(/Phylogenle #\d+ · 2 guesses/u)).toContainText(
    `250 → ✅`,
  )
})

test(`a guess made earlier is still there after a reload`, async ({ page }) => {
  await page.goto(`/`)
  await page.getByRole(`textbox`, { name: `Guess a clade` }).fill(`Parr`)
  await page.getByRole(`option`, { name: `Parrots` }).click()
  await expect(page.getByText(`64 mya`).first()).toBeVisible()

  await page.reload()

  await expect(page.getByText(`64 mya`).first()).toBeVisible()
})

test(`a guess no closer than an earlier miss doesn't count`, async ({
  page,
}) => {
  await page.goto(`/`)
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })
  await guessBox.fill(`Parr`)
  await page.getByRole(`option`, { name: `Parrots` }).click()
  await expect(page.getByText(`64 mya`).first()).toBeVisible()

  await guessBox.fill(`Croc`)
  await page.getByRole(`option`, { name: `Crocodiles` }).click()

  await expect(page.getByRole(`status`)).toContainText(
    `Crocodiles isn’t closer than Parrots`,
  )
  await expect(page.getByText(`250 mya`)).toHaveCount(0)
})

test(`in hard mode, a guess no closer than an earlier miss counts`, async ({
  page,
}) => {
  await page.goto(`/`)
  await page.getByRole(`button`, { name: `Settings` }).click()
  // The switch's input is visually hidden, so the click goes to its label
  await page.getByText(`Hard mode`, { exact: true }).click()
  await expect(page.getByRole(`switch`, { name: `Hard mode` })).toBeChecked()
  await page.keyboard.press(`Escape`)
  const guessBox = page.getByRole(`textbox`, { name: `Guess a clade` })
  await guessBox.fill(`Parr`)
  await page.getByRole(`option`, { name: `Parrots` }).click()
  await expect(page.getByText(`64 mya`).first()).toBeVisible()

  await guessBox.fill(`Croc`)
  await page.getByRole(`option`, { name: `Crocodiles` }).click()

  await expect(page.getByText(`250 mya`).first()).toBeVisible()
})

test(`a puzzle after anyone's today isn't served`, async ({ request }) => {
  const response = await request.get(`/api/puzzles/100000`)

  expect(response.status()).toBe(404)
})
