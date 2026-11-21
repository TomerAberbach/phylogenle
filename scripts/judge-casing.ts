// Asks Claude how each accepted Verdict's English Display name reads in the
// middle of a sentence, and saves the answers: whether it keeps its first
// capital, such as "American crow" against "honey bees", to data/casing.json,
// and whether it's plural, collective, or singular, such as "owls", "beech
// family", or "lion", to data/name-forms.json. Scientific names are left out.
// Saves after every batch, so a rerun judges only names it hasn't
import {
  readCasing,
  readNameForms,
  readReviewedTaxonNames,
  readVerdicts,
  writeCasing,
  writeNameForms,
} from '../pipeline/files/data-files.ts'
import { judgeCasing, listUnjudgedNames } from '../pipeline/names/casing.ts'
import { judgeNameForms } from '../pipeline/names/name-forms.ts'
import { applyReviewedTaxonNames } from '../pipeline/names/reviewed-taxon-names.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 300

// With reviewed scientific names, which decide whether a Display name is one
const verdicts = applyReviewedTaxonNames(
  readVerdicts().values().toArray(),
  readReviewedTaxonNames(),
)

const casing = readCasing()
const pendingCasing = chunk(listUnjudgedNames(verdicts, casing), BATCH_SIZE)
console.log(`Judging the casing of ${pendingCasing.length} batches`)
await runConcurrently(pendingCasing, async batch => {
  for (const [name, isCapitalized] of await withRetries(() =>
    judgeCasing(batch, askClaude),
  )) {
    casing.set(name, isCapitalized)
  }
  writeCasing(casing)
})
const capitalizedCount = casing.values().filter(Boolean).toArray().length
console.log(`${capitalizedCount} of ${casing.size} names keep their capital`)

const forms = readNameForms()
const pendingForms = chunk(listUnjudgedNames(verdicts, forms), BATCH_SIZE)
console.log(`Judging the form of ${pendingForms.length} batches`)
let finished = 0
await runConcurrently(pendingForms, async batch => {
  for (const [name, form] of await withRetries(() =>
    judgeNameForms(batch, askClaude),
  )) {
    forms.set(name, form)
  }
  writeNameForms(forms)
  finished++
  console.log(`${finished} of ${pendingForms.length} batches judged`)
})
const collectiveCount = forms
  .values()
  .filter(form => form === `collective`)
  .toArray().length
console.log(`${collectiveCount} of ${forms.size} names are collective`)
