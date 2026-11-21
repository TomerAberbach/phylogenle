// Asks Claude whether each accepted Verdict's English Display name keeps its
// first capital in the middle of a sentence, such as "American crow" against
// "honey bees", and saves the answers to data/casing.json. Scientific names
// always keep it, so they're left out. Saves after every batch, so a rerun
// judges only names it hasn't
import {
  readCasing,
  readVerdicts,
  writeCasing,
} from '../pipeline/files/data-files.ts'
import { judgeCasing } from '../pipeline/names/casing.ts'
import { isScientificDisplayName } from '../pipeline/names/verdicts.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 300

const casing = readCasing()
const pending = [
  ...new Set(
    readVerdicts()
      .values()
      .filter(verdict => verdict.accept)
      .filter(verdict => !isScientificDisplayName(verdict))
      .map(({ displayName }) => displayName)
      .filter(name => !casing.has(name)),
  ),
]
const batches = chunk(pending, BATCH_SIZE)
console.log(`Judging ${pending.length} names in ${batches.length} batches`)

let finished = 0
await runConcurrently(batches, async batch => {
  for (const [name, isCapitalized] of await withRetries(() =>
    judgeCasing(batch, askClaude),
  )) {
    casing.set(name, isCapitalized)
  }
  writeCasing(casing)
  finished++
  console.log(`${finished} batches judged`)
})
const capitalizedCount = casing.values().filter(Boolean).toArray().length
console.log(`${capitalizedCount} of ${casing.size} names keep their capital`)
