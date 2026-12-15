// Asks Claude for Answer facts about each Answer, from its English Wikipedia
// article's introduction, and saves them to data/answer-facts.json.enc. Saves
// after every batch, so a rerun asks only about Answers without facts,
// or whose facts start with a pronoun or use a name they've gained since. Then
// Blind tests the second fact of each Answer known well enough to schedule,
// unless it was tested before, and rewrites the ones that give their Answer away
import { askForAnswerFacts, isUsableFact } from '../pipeline/answer-facts.ts'
import { blindTestSecondFacts } from '../pipeline/blind-test.ts'
import {
  readAnswerFacts,
  readArticleSitelinks,
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
  writeAnswerFacts,
} from '../pipeline/files/data-files.ts'
import {
  findArticle,
  listPossibleAnswers,
  listSchedulable,
} from '../pipeline/game-data.ts'
import { isSpecies } from '../pipeline/names/candidates.ts'
import { writeRealTaxonName } from '../pipeline/names/gaps.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'
import { fetchIntros } from '../pipeline/sources/wikipedia.ts'

const BATCH_SIZE = 20
const BLIND_TEST_BATCH_SIZE = 30

const facts = readAnswerFacts()
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const articles = new Map(
  readWikipediaArticles()
    .entries()
    .map(([ott, { article }]) => [ott, article]),
)

const verdicts = readVerdicts().values().toArray()
const answers = listPossibleAnswers(verdicts).map(
  ({ ott, displayName, aliases, taxonName }) => ({
    ott,
    name: displayName,
    otherNames: aliases,
    taxonName: writeRealTaxonName(taxonName),
    isSpecies: isSpecies(candidates.get(ott)),
    article: findArticle(ott, candidates, articles),
  }),
)
const pending = answers.filter(
  answer =>
    facts.get(answer.ott)?.facts.some(fact => !isUsableFact(fact, answer)) ??
    true,
)
const intros = await fetchIntros(
  pending.map(({ article }) => article).filter(Boolean),
)
await askInBatches({
  items: pending.map(({ article, ...answer }) => ({
    ...answer,
    intro: intros.get(article) ?? ``,
  })),
  batchSize: BATCH_SIZE,
  ask: batch => askForAnswerFacts(batch, askClaude),
  onBatch: written => {
    for (const [ott, answerFacts] of written) {
      facts.set(ott, { facts: answerFacts, blindTest: `untested` })
    }
    writeAnswerFacts(facts)
  },
})
console.log(`${facts.size} Answers have facts`)

const schedulable = new Set(
  listSchedulable(verdicts, candidates, readArticleSitelinks()).map(
    ({ ott }) => ott,
  ),
)
await askInBatches({
  items: answers.flatMap(answer => {
    const saved = facts.get(answer.ott)
    return saved?.blindTest === `untested` && schedulable.has(answer.ott)
      ? { ...answer, facts: saved.facts }
      : []
  }),
  batchSize: BLIND_TEST_BATCH_SIZE,
  ask: batch => blindTestSecondFacts(batch, askClaude),
  onBatch: (results, batch) => {
    for (const { ott } of batch) {
      const { facts: tested, isGivenAway } = results.get(ott)!
      facts.set(ott, {
        facts: tested,
        blindTest: isGivenAway ? `givenAway` : `passed`,
      })
    }
    writeAnswerFacts(facts)
  },
})
const givenAway = answers
  .filter(
    ({ ott }) =>
      schedulable.has(ott) && facts.get(ott)?.blindTest === `givenAway`,
  )
  .map(({ name }) => name)
if (givenAway.length > 0) {
  console.log(
    `\nThe first two facts still give away ${givenAway.length} Answers:`,
  )
  for (const name of givenAway.toSorted()) {
    console.log(`  ${name}`)
  }
}
