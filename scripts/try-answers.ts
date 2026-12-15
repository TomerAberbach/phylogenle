// Tries whether each possible Answer known well enough to schedule is fair, by
// Claude arguing both sides and judging, and saves the votes to
// data/answer-trials.json.enc. Saves after every batch, so a rerun tries only
// those never tried, renamed since, or that lost and whose aliases have changed
import { listUntried, tryAnswers } from '../pipeline/answer-trials.ts'
import {
  readAnswerTrials,
  readArticleSitelinks,
  readCandidates,
  readVerdicts,
  writeAnswerTrials,
} from '../pipeline/files/data-files.ts'
import { listSchedulable } from '../pipeline/game-data.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 22

const trials = readAnswerTrials()
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
await askInBatches({
  items: listUntried(
    listSchedulable(
      readVerdicts().values().toArray(),
      candidates,
      readArticleSitelinks(),
    ),
    trials,
  ).map(({ ott, displayName, aliases }) => ({
    ott,
    name: displayName,
    aliases,
  })),
  batchSize: BATCH_SIZE,
  ask: batch => tryAnswers(batch, askClaude),
  onBatch: (votes, batch) => {
    for (const { ott, name, aliases } of batch) {
      trials.set(ott, { name, aliases, ...votes.get(ott)! })
    }
    writeAnswerTrials(trials)
  },
})
console.log(`${trials.size} Clades have been tried`)
