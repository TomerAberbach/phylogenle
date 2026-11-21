// Asks Claude to check the names of every accepted Verdict that no audit has
// checked since its review, and saves the corrections to data/verdicts.json.
// With `--plurals`, it instead checks every accepted Verdict whose Display name
// looks wrong in number: a group's that isn't plural and isn't its scientific
// name, or a species' that ends in "s". Batches hold related Clades together,
// so the audit can compare their names. Saves after every batch, so a rerun
// audits only what's left
import {
  readCandidates,
  readVerdicts,
  writeVerdicts,
} from '../pipeline/files/data-files.ts'
import { auditVerdicts } from '../pipeline/names/audit.ts'
import { SPECIES_RANKS } from '../pipeline/names/candidates.ts'
import { isScientificDisplayName } from '../pipeline/names/verdicts.ts'
import type { AcceptedVerdict } from '../pipeline/names/verdicts.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'

const BATCH_SIZE = 100

/** The rule the `--plurals` pass checks */
const PLURALS_FOCUS = `a group's English displayName is plural ("Abalones", "Pumas"), and a species' is singular ("Puna ibis", whose "s" is part of the name). Leave a scientific name, an irregular plural ("Deer", "Sac fungi"), and a mass noun ("Cotton", "Rye") as they are. Correct aliases only where they're wrong for another reason`

/**
 * Whether a Display name may be singular for a group, or plural for a species,
 * leaving out a scientific name, which has no plural
 */
const looksWrongInNumber = ({
  ott,
  displayName,
  taxonName,
}: AcceptedVerdict) => {
  const name = displayName.replace(/ \(.*\)$/u, ``)
  return SPECIES_RANKS.has(candidates.get(ott)?.rank ?? ``)
    ? name.endsWith(`s`)
    : !name.endsWith(`s`) &&
        !isScientificDisplayName({ displayName: name, taxonName })
}

const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const verdicts = readVerdicts()
/** Ordered by lineage from the root, so relatives share a batch */
const lineageOf = ({ ott }: AcceptedVerdict) =>
  (candidates.get(ott)?.lineage ?? []).toReversed().join(` `)
const checksPlurals = process.argv.includes(`--plurals`)
const pending = verdicts
  .values()
  .filter(
    (verdict): verdict is AcceptedVerdict =>
      verdict.accept &&
      (checksPlurals ? looksWrongInNumber(verdict) : !verdict.audited),
  )
  .toArray()
  .sort((first, second) => lineageOf(first).localeCompare(lineageOf(second)))
const batches = chunk(pending, BATCH_SIZE)
console.log(`Auditing ${pending.length} verdicts in ${batches.length} batches`)

let finished = 0
let changed = 0
await runConcurrently(batches, async batch => {
  const audited = await withRetries(() =>
    auditVerdicts(
      batch,
      candidates,
      askClaude,
      checksPlurals ? PLURALS_FOCUS : undefined,
    ),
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
