// Asks Claude for a Verdict on each of the best-known Candidates and each
// Candidate with a suggested name, and saves them to data/verdicts.json.
// Saves after every batch, so a rerun reviews only the Candidates that lack a
// Verdict for their current names. Pass a number to review that many of the
// best-known Candidates, and `--rejected` to review rejected Candidates again,
// as after the rules for accepting change
import type { Candidate } from './candidates.ts'
import { askClaude, runConcurrently, withRetries } from './claude.ts'
import {
  readCandidates,
  readSuggestedNames,
  readVerdicts,
  writeVerdicts,
} from './data-files.ts'
import { reviewCandidates } from './verdicts.ts'

const DEFAULT_REVIEW_COUNT = 10_000
const BATCH_SIZE = 50
const CONCURRENCY = 4

const options = process.argv.slice(2)
const isReviewingRejected = options.includes(`--rejected`)
const reviewCount = Number(
  options.find(option => option !== `--rejected`) ?? DEFAULT_REVIEW_COUNT,
)
const suggested = new Set(readSuggestedNames().map(({ ott }) => ott))
const candidates = readCandidates().filter(
  ({ ott }, index) => index < reviewCount || suggested.has(ott),
)
const verdicts = readVerdicts()
const pending = candidates.filter(({ ott, names }) => {
  const verdict = verdicts.get(ott)
  return (
    JSON.stringify(verdict?.names) !== JSON.stringify(names) ||
    (isReviewingRejected && !verdict!.accept)
  )
})
const batches: Candidate[][] = []
for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  batches.push(pending.slice(start, start + BATCH_SIZE))
}
console.log(
  `Reviewing ${pending.length} of ${candidates.length} candidates in ${batches.length} batches`,
)

let finished = 0
await runConcurrently(batches, CONCURRENCY, async batch => {
  // Retries a reply that misses a Candidate, too
  for (const verdict of await withRetries(() =>
    reviewCandidates(batch, askClaude),
  )) {
    verdicts.set(verdict.ott, verdict)
  }
  writeVerdicts(verdicts)
  finished++
  console.log(`${finished} batches reviewed`)
})
console.log(`Saved ${verdicts.size} verdicts`)
