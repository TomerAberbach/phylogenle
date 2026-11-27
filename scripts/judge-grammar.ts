// Asks Claude how each accepted Verdict's English Display name reads in the
// middle of a sentence, and saves the answers to data/name-grammar.json:
// whether it keeps its first capital, such as "American crow" against "honey
// bees", and whether it's plural, collective, singular, or mass, such as "owls",
// "beech family", "lion", or "cotton". Scientific names are left out. Saves after every
// batch, so a rerun judges only names it hasn't. Then asks what one member of
// each plural or mass name is, such as "an owl"
import {
  readNameGrammar,
  readVerdicts,
  writeNameGrammar,
} from '../pipeline/files/data-files.ts'
import {
  judgeGrammar,
  judgeMembers,
  listNamesWithoutMembers,
  listUnjudgedNames,
} from '../pipeline/names/name-grammar.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 300

/** Smaller, since the reply has every name */
const MEMBER_BATCH_SIZE = 100

const verdicts = readVerdicts().values().toArray()
const grammar = readNameGrammar()
await askInBatches({
  items: listUnjudgedNames(verdicts, grammar),
  batchSize: BATCH_SIZE,
  ask: batch => judgeGrammar(batch, askClaude),
  onBatch: judged => {
    for (const [name, nameGrammar] of judged) {
      grammar.set(name, nameGrammar)
    }
    writeNameGrammar(grammar)
  },
})
await askInBatches({
  items: listNamesWithoutMembers(verdicts, grammar),
  batchSize: MEMBER_BATCH_SIZE,
  ask: batch => judgeMembers(batch, askClaude),
  onBatch: members => {
    for (const [name, member] of members) {
      grammar.set(name, { ...grammar.get(name)!, ...member })
    }
    writeNameGrammar(grammar)
  },
})
