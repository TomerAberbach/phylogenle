import { expect, test } from 'vitest'
import { readArticles } from './wikipedia.ts'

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
          { title: `Zzz`, missing: true },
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
