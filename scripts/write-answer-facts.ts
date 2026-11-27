// Asks Claude for Answer facts about each Answer, from its English Wikipedia
// article's introduction, and saves them to data/answer-facts.json.enc. Saves
// after every batch, so a rerun asks only about Answers without facts,
// or whose facts start with a pronoun or use a name they've gained since
import { askForAnswerFacts, isUsableFact } from '../pipeline/answer-facts.ts'
import {
  readAnswerFacts,
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
  writeAnswerFacts,
} from '../pipeline/files/data-files.ts'
import { findArticle, listPossibleAnswers } from '../pipeline/game-data.ts'
import { isSpecies } from '../pipeline/names/candidates.ts'
import { writeRealTaxonName } from '../pipeline/names/gaps.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'
import { fetchIntros } from '../pipeline/sources/wikipedia.ts'

const BATCH_SIZE = 20

const facts = readAnswerFacts()
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const articles = new Map(
  readWikipediaArticles()
    .entries()
    .map(([ott, { article }]) => [ott, article]),
)

const pending = listPossibleAnswers(readVerdicts().values())
  .map(({ ott, displayName, aliases, taxonName }) => ({
    ott,
    name: displayName,
    otherNames: aliases,
    taxonName: writeRealTaxonName(taxonName),
    isSpecies: isSpecies(candidates.get(ott)),
    article: findArticle(ott, candidates, articles),
  }))
  .filter(
    answer =>
      facts.get(answer.ott)?.some(fact => !isUsableFact(fact, answer)) ?? true,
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
      facts.set(ott, answerFacts)
    }
    writeAnswerFacts(facts)
  },
})
console.log(`${facts.size} Answers have facts`)
