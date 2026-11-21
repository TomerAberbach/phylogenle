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
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 300

const grammar = readNameGrammar()
await askInBatches({
  items: listUnjudgedNames(readVerdicts().values(), grammar),
  batchSize: BATCH_SIZE,
  ask: batch => judgeGrammar(batch, askClaude),
  onBatch: judged => {
    for (const [name, nameGrammar] of judged) {
      grammar.set(name, nameGrammar)
    }
    writeNameGrammar(grammar)
  },
})
