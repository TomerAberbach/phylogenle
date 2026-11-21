// Asks Claude for a Verdict on each of the best-known Candidates and each
// Candidate with a Suggested name, and saves them to data/verdicts.json.
// Saves after every batch, so a rerun reviews only the Candidates that lack a
// Verdict for their current names. Pass a number to review that many of the
// best-known Candidates, and `--rejected` to review rejected Candidates again,
// as after the rules for accepting change
import { isDeepStrictEqual, parseArgs } from 'node:util'
import {
  readCandidates,
  readStoredVerdicts,
  readSuggestedNames,
  writeVerdicts,
} from '../pipeline/files/data-files.ts'
import { reviewCandidates } from '../pipeline/names/verdicts.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'

const DEFAULT_REVIEW_COUNT = 10_000
const BATCH_SIZE = 50

// Throws on an unknown flag, such as a misspelled `--rejected`
const { values, positionals } = parseArgs({
  options: { rejected: { type: `boolean`, default: false } },
  allowPositionals: true,
})
const isReviewingRejected = values.rejected
const reviewCount = Number(positionals[0] ?? DEFAULT_REVIEW_COUNT)
if (positionals.length > 1 || !Number.isSafeInteger(reviewCount)) {
  throw new Error(
    `Pass at most one argument besides --rejected, a number of Candidates, not ${positionals.join(` `)}`,
  )
}
const suggested = new Set(readSuggestedNames().map(({ ott }) => ott))
const candidates = readCandidates().filter(
  ({ ott }, index) => index < reviewCount || suggested.has(ott),
)
const verdicts = readStoredVerdicts()
const pending = candidates.filter(({ ott, names }) => {
  const verdict = verdicts.get(ott)
  return (
    !isDeepStrictEqual(verdict?.names, names) ||
    (isReviewingRejected && !verdict!.accept)
  )
})
const batches = chunk(pending, BATCH_SIZE)
console.log(
  `Reviewing ${pending.length} of ${candidates.length} candidates in ${batches.length} batches`,
)

let finished = 0
await runConcurrently(batches, async batch => {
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
