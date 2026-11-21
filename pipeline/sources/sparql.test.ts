import { expect, test } from 'vitest'
import { parseSparqlJson } from './sparql.ts'

const results = (
  vars: string[],
  bindings: Record<string, { type: string; value: string }>[],
): string => JSON.stringify({ head: { vars }, results: { bindings } }, null, 2)

test(`entity, article, and image IRIs read as their decoded names`, () => {
  const json = results(
    [`item`, `article`, `image`],
    [
      {
        item: { type: `uri`, value: `http://www.wikidata.org/entity/Q140` },
        article: { type: `uri`, value: `https://en.wikipedia.org/wiki/Lion` },
        image: {
          type: `uri`,
          value: `http://commons.wikimedia.org/wiki/Special:FilePath/Lion%20waiting.jpg`,
        },
      },
    ],
  )

  expect(parseSparqlJson(json)).toStrictEqual([
    [`Q140`, `Lion`, `Lion waiting.jpg`],
  ])
})

test(`literals read as their text, in the order of the query's variables`, () => {
  const json = results(
    [`ott`, `name`],
    [
      {
        name: { type: `literal`, value: `Say "meow"` },
        ott: { type: `literal`, value: `563151` },
      },
    ],
  )

  expect(parseSparqlJson(json)).toStrictEqual([[`563151`, `Say "meow"`]])
})

test(`an unbound variable reads as empty`, () => {
  const json = results(
    [`name`, `image`],
    [{ name: { type: `literal`, value: `Lion` } }],
  )

  expect(parseSparqlJson(json)).toStrictEqual([[`Lion`, ``]])
})

test.each([
  { cut: `within a row`, at: (json: string) => json.indexOf(`Q14`) },
  {
    cut: `at the end of a line`,
    at: (json: string) => json.indexOf(`\n`, json.indexOf(`Lion`)) + 1,
  },
])(`a response cut short $cut reads as undefined`, ({ at }) => {
  const json = results(
    [`item`, `name`],
    [
      {
        item: { type: `uri`, value: `http://www.wikidata.org/entity/Q140` },
        name: { type: `literal`, value: `Lion` },
      },
      {
        item: { type: `uri`, value: `http://www.wikidata.org/entity/Q146` },
        name: { type: `literal`, value: `Cat` },
      },
    ],
  )

  expect(parseSparqlJson(json.slice(0, at(json)))).toBeUndefined()
})

test(`a response that ends in the service's timeout error reads as undefined`, () => {
  const json = `{\n  "head" : {\n    "vars" : [ "item" ]\n  },\n  "results" : {\n    "bindings" : [ {\nSPARQL-QUERY: queryStr=SELECT ?item\njava.util.concurrent.TimeoutException\n\tat java.util.concurrent.FutureTask.get(FutureTask.java:205)\n`

  expect(parseSparqlJson(json)).toBeUndefined()
})
