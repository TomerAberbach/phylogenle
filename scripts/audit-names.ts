// Asks Claude to check the names of every accepted Verdict that no audit has
// checked since its review, and saves the corrections to data/verdicts.json.
// Batches hold related Clades together, so the audit can compare their names.
// Saves after every batch, so a rerun audits only what's left
import { auditVerdicts } from './audit.ts'
import { askClaude, runConcurrently, withRetries } from './claude.ts'
import { readCandidates, readVerdicts, writeVerdicts } from './data-files.ts'
import type { AcceptedVerdict } from './verdicts.ts'

const BATCH_SIZE = 100
const CONCURRENCY = 4

const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const verdicts = readVerdicts()
// Ordered by lineage from the root, so relatives share a batch
const lineageOf = ({ ott }: AcceptedVerdict) =>
  (candidates.get(ott)?.lineage ?? []).toReversed().join(` `)
const pending = verdicts
  .values()
  .filter(
    (verdict): verdict is AcceptedVerdict => verdict.accept && !verdict.audited,
  )
  .toArray()
  .sort((first, second) => lineageOf(first).localeCompare(lineageOf(second)))
const batches: AcceptedVerdict[][] = []
for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  batches.push(pending.slice(start, start + BATCH_SIZE))
}
console.log(`Auditing ${pending.length} verdicts in ${batches.length} batches`)

let finished = 0
let changed = 0
await runConcurrently(batches, CONCURRENCY, async batch => {
  const audited = await withRetries(() =>
    auditVerdicts(batch, candidates, askClaude),
  )
  for (const [index, verdict] of audited.entries()) {
    if (verdict.reason !== batch[index]!.reason) {
      changed++
      console.log(`${verdict.taxonName}: ${verdict.reason}`)
    }
    verdicts.set(verdict.ott, verdict)
  }
  writeVerdicts(verdicts)
  finished++
  console.log(`${finished} batches audited`)
})
console.log(`Corrected ${changed} verdicts`)
