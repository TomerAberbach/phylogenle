import { expect, test } from 'vitest'
import { parseSparqlTsv } from './sparql.ts'

test(`entity, article, and image IRIs read as their decoded names`, () => {
  const tsv = [
    `?item\t?article\t?image`,
    `<http://www.wikidata.org/entity/Q140>\t<https://en.wikipedia.org/wiki/Lion>\t<http://commons.wikimedia.org/wiki/Special:FilePath/Lion%20waiting.jpg>`,
  ].join(`\n`)

  expect(parseSparqlTsv(tsv)).toStrictEqual([
    [`Q140`, `Lion`, `Lion waiting.jpg`],
  ])
})

test.each([
  { term: `"Lion"@en`, value: `Lion` },
  { term: `"563151"`, value: `563151` },
  { term: String.raw`"Say \"meow\""@en`, value: `Say "meow"` },
])(`the literal $term reads as "$value"`, ({ term, value }) => {
  const tsv = `?name\n${term}\n`

  expect(parseSparqlTsv(tsv)).toStrictEqual([[value]])
})

test(`an unbound column reads as empty`, () => {
  const tsv = `?name\t?image\n"Lion"@en\t\n`

  expect(parseSparqlTsv(tsv)).toStrictEqual([[`Lion`, ``]])
})

test(`a response cut short within a row reads as undefined`, () => {
  const tsv = `?item\t?name\n<http://www.wikidata.org/entity/Q140>\t"Lion"@en\n<http://www.wikidata.org/entity/Q14`

  expect(parseSparqlTsv(tsv)).toBeUndefined()
})
