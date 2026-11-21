// Asks Claude to check the names of every accepted Verdict that no audit has
// checked since its review, and saves the corrections to data/verdicts.json.
// With `--plurals`, it instead checks every accepted Verdict whose Display name
// looks wrong in number: a group's that isn't plural and isn't its scientific
// name, or a species' that ends in "s". With `--aliases`, it instead checks
// every Answer for everyday names its aliases lack. With `--members`, it instead
// checks that every Clade placed by its members holds only members of the group
// its name means. Batches hold related Clades
// together, so the audit can compare their names. Saves after every batch, so a
// rerun without a flag audits only what's left
import {
  readCandidates,
  readVerdicts,
  writeVerdicts,
} from '../pipeline/files/data-files.ts'
import { auditVerdicts } from '../pipeline/names/audit.ts'
import { SPECIES_RANKS } from '../pipeline/names/candidates.ts'
import { isMadeUpName } from '../pipeline/names/gaps.ts'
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

/** The rule the `--aliases` pass checks */
const ALIASES_FOCUS = `aliases include every everyday English name for this clade that players would type, with its common spellings and its singular and plural forms ("Wild boar" and "Boar" for Sus scrofa). Add a missing name only when it means exactly this clade, and never a name for a broader, narrower, or different group. Keep displayName unless it's wrong. Reply only with the entries whose aliases change`

/**
 * The rule the `--members` pass checks. A Suggested name placed by its members
 * names their most recent common ancestor, which in the Dated tree can hold
 * groups outside the one the name means, such as the roses under
 * "Superasterids"
 */
const MEMBERS_FOCUS = `the clade was placed at the most recent common ancestor of a few members, and this tree's topology can make that ancestor hold groups outside the one the name means. Check every example against displayName. If any example falls outside the group the name means, such as a rose under "Superasterids" or a lemon under "Fabids", set accept to false. Reply only with those entries`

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

/**
 * The passes a flag selects, each auditing the accepted Verdicts it selects
 * with a rule to check closely. Without a flag, the audit checks every accepted
 * Verdict no audit has checked
 */
const PASSES = {
  '--plurals': { select: looksWrongInNumber, focus: PLURALS_FOCUS },
  '--aliases': {
    select: ({ answer }: AcceptedVerdict) => answer,
    focus: ALIASES_FOCUS,
  },
  '--members': {
    select: ({ taxonName }: AcceptedVerdict) => isMadeUpName(taxonName),
    focus: MEMBERS_FOCUS,
  },
}

const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const verdicts = readVerdicts()
/** Ordered by lineage from the root, so relatives share a batch */
const lineageOf = ({ ott }: AcceptedVerdict) =>
  (candidates.get(ott)?.lineage ?? []).toReversed().join(` `)
const { select, focus } = Object.entries(PASSES).find(([flag]) =>
  process.argv.includes(flag),
)?.[1] ?? {
  select: (verdict: AcceptedVerdict) => !verdict.audited,
  focus: undefined,
}
const pending = verdicts
  .values()
  .filter(
    (verdict): verdict is AcceptedVerdict => verdict.accept && select(verdict),
  )
  .toArray()
  .sort((first, second) => lineageOf(first).localeCompare(lineageOf(second)))
const batches = chunk(pending, BATCH_SIZE)
console.log(`Auditing ${pending.length} verdicts in ${batches.length} batches`)

let finished = 0
let changed = 0
await runConcurrently(batches, async batch => {
  const audited = await withRetries(() =>
    auditVerdicts(batch, candidates, askClaude, focus),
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
