import { expect, test } from 'vitest'
import { rankByFame } from './fame.ts'

test(`groups come first, then species, lists of names, and scientific names, each best known first`, () => {
  const otts = rankByFame(
    {
      otts: [1, 2, 0, 3, 4, 5, 6],
      names: [
        `Lemna`,
        `Hedgehogs and gymnures`,
        ``,
        `Lion`,
        `Shrews`,
        `Cats`,
        `Robin (Erithacus)`,
      ],
    },
    {
      sitelinksOf: ott => [0, 600, 500, 400, 10, 20, 300][ott]!,
      isSpecies: ott => ott === 3,
      isScientific: ott => ott === 1,
    },
  )

  expect(otts).toStrictEqual([5, 4, 3, 2, 6, 1])
})
