// Asks Claude for Answer facts about each Answer, from its English Wikipedia
// article's introduction, and saves them to data/answer-facts.json.enc. Saves
// after every batch, so a rerun asks only about Answers without facts
import { askForAnswerFacts } from '../pipeline/answer-facts.ts'
import {
  readAnswerFacts,
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
  writeAnswerFacts,
} from '../pipeline/files/data-files.ts'
import { listPossibleAnswers } from '../pipeline/game-data.ts'
import { isSpecies } from '../pipeline/names/candidates.ts'
import { isMadeUpName } from '../pipeline/names/gaps.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'
import { fetchIntros } from '../pipeline/sources/wikipedia.ts'

const BATCH_SIZE = 20

const facts = readAnswerFacts()
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const lookedUp = readWikipediaArticles()
// An empty title means the lookup found none
const articleOf = (ott: number): string =>
  [candidates.get(ott)?.article, lookedUp.get(ott)?.article].find(Boolean) ?? ``

const pending = listPossibleAnswers(readVerdicts().values()).filter(
  ({ ott }) => !facts.has(ott),
)
const intros = await fetchIntros(
  pending.map(({ ott }) => articleOf(ott)).filter(Boolean),
)
await askInBatches({
  items: pending.map(({ ott, displayName, aliases, taxonName }) => ({
    ott,
    name: displayName,
    otherNames: aliases,
    taxonName: isMadeUpName(taxonName) ? `` : taxonName,
    isSpecies: isSpecies(candidates.get(ott)),
    intro: intros.get(articleOf(ott)) ?? ``,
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
