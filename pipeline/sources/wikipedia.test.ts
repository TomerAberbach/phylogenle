import { expect, test } from 'vitest'
import { readArticles, readIntros } from './wikipedia.ts'

test(`each title leads to its article through normalizing and redirects`, () => {
  const articles = readArticles(
    [`stingless bees`, `Termites`, `Mercury`, `Zzz`, `Talk:Bee`],
    {
      query: {
        normalized: [{ from: `stingless bees`, to: `Stingless bees` }],
        redirects: [
          { from: `Stingless bees`, to: `Stingless bee` },
          { from: `Termites`, to: `Termite` },
        ],
        pages: [
          { title: `Stingless bee`, pageprops: { wikibase_item: `Q1` } },
          { title: `Termite`, pageprops: { wikibase_item: `Q2` } },
          { title: `Talk:Bee` },
          { title: `Mercury`, pageprops: { disambiguation: `` } },
          { title: `Zzz` },
        ],
      },
    },
  )

  expect(articles).toStrictEqual(
    new Map([
      [`stingless bees`, { title: `Stingless_bee`, item: `Q1` }],
      [`Termites`, { title: `Termite`, item: `Q2` }],
    ]),
  )
})

test(`each article title leads to its introduction through normalizing and redirects`, () => {
  const intros = readIntros([`Snow_leopard`, `Termites`, `Zzz`], {
    query: {
      normalized: [{ from: `Snow_leopard`, to: `Snow leopard` }],
      redirects: [{ from: `Termites`, to: `Termite` }],
      pages: [
        { title: `Snow leopard`, extract: ` A big cat of Asia's mountains. ` },
        { title: `Termite`, extract: `Small insects that eat wood.` },
        { title: `Zzz` },
      ],
    },
  })

  expect(intros).toStrictEqual(
    new Map([
      [`Snow_leopard`, `A big cat of Asia's mountains.`],
      [`Termites`, `Small insects that eat wood.`],
    ]),
  )
})
