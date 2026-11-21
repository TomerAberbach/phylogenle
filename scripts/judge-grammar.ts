// Asks Claude how each accepted Verdict's English Display name reads in the
// middle of a sentence, and saves the answers to data/name-grammar.json:
// whether it keeps its first capital, such as "American crow" against "honey
// bees", and whether it's plural, collective, or singular, such as "owls",
// "beech family", or "lion". Scientific names are left out. Saves after every
// batch, so a rerun judges only names it hasn't
import {
  readNameGrammar,
  readVerdicts,
  writeNameGrammar,
} from '../pipeline/files/data-files.ts'
import {
  judgeGrammar,
  listUnjudgedNames,
} from '../pipeline/names/name-grammar.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 300

const grammar = readNameGrammar()
const batches = chunk(
  listUnjudgedNames(readVerdicts().values(), grammar),
  BATCH_SIZE,
)
let finished = 0
await runConcurrently(batches, async batch => {
  for (const [name, judged] of await withRetries(() =>
    judgeGrammar(batch, askClaude),
  )) {
    grammar.set(name, judged)
  }
  writeNameGrammar(grammar)
  finished++
  console.log(`${finished} of ${batches.length} batches judged`)
})
