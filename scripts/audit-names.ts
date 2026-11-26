// Asks Claude to check the names of every accepted Verdict that no audit has
// checked since its review, and saves the corrections to data/verdicts.json.
// With `--plurals`, it instead checks every accepted Verdict whose Display name
// data/name-grammar.json judged wrong in number: a group's singular, or a
// species' plural. With `--common-names`, it instead checks every scientific
// Display name for an English name that covers the same clade. With
// `--aliases`, it instead checks every Answer for everyday names its aliases
// lack. With `--members`, it instead checks that every Clade placed by its
// members holds only members of the group its name means. Batches hold related
// Clades together, so the audit can compare their names. Saves after every
// batch, so a rerun without a flag audits only what's left
import { parseArgs } from 'node:util'
import { spellings } from '../app/puzzle/spellings.ts'
import {
  readCandidates,
  readNameGrammar,
  readStoredVerdicts,
  writeVerdicts,
} from '../pipeline/files/data-files.ts'
import { auditVerdicts } from '../pipeline/names/audit.ts'
import { isSpecies } from '../pipeline/names/candidates.ts'
import { isMadeUpName } from '../pipeline/names/gaps.ts'
import { isScientificDisplayName } from '../pipeline/names/verdicts.ts'
import type { AcceptedVerdict, Verdict } from '../pipeline/names/verdicts.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'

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

/** The rule the `--common-names` pass checks */
const COMMON_NAMES_FOCUS = `displayName is a scientific name. If English speakers have an everyday English name for exactly this clade, such as "Sifakas" for Propithecus or "Bluebells" for Hyacinthoides, set displayName to it, in sentence case, plural for a group and singular for a species, and keep the scientific name among aliases. Use a technical English name only where it's widely used, such as "Squamates". Keep the scientific name where no English name covers exactly this clade. Reply only with the entries whose displayName changes`

/**
 * Whether data/name-grammar.json judged a Display name singular for a group, or
 * plural for a species. A scientific name has no form
 */
const looksWrongInNumber = ({ ott, displayName }: AcceptedVerdict) =>
  grammar.get(displayName)?.form ===
  (isSpecies(candidates.get(ott)) ? `plural` : `singular`)

/**
 * The passes a flag selects, each auditing the accepted Verdicts it selects
 * with a rule to check closely. Without a flag, the audit checks every accepted
 * Verdict no audit has checked
 */
const PASSES = {
  plurals: { select: looksWrongInNumber, focus: PLURALS_FOCUS },
  aliases: {
    select: ({ answer }: AcceptedVerdict) => answer,
    focus: ALIASES_FOCUS,
  },
  members: {
    select: ({ taxonName }: AcceptedVerdict) => isMadeUpName(taxonName),
    focus: MEMBERS_FOCUS,
  },
  'common-names': {
    select: isScientificDisplayName,
    focus: COMMON_NAMES_FOCUS,
  },
}

const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const grammar = readNameGrammar()
const verdicts = readStoredVerdicts()
/** Ordered by lineage from the root, so relatives share a batch */
const lineageOf = ({ ott }: AcceptedVerdict) =>
  (candidates.get(ott)?.lineage ?? []).toReversed().join(` `)
// Throws on an unknown flag
const { values: flags } = parseArgs({
  options: {
    plurals: { type: `boolean` },
    aliases: { type: `boolean` },
    members: { type: `boolean` },
    'common-names': { type: `boolean` },
  },
})
const { select, focus } = Object.entries(PASSES).find(
  ([flag]) => flags[flag as keyof typeof PASSES],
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
/**
 * Whether a correction renames the Clade to another accepted Clade's Display
 * name, in the singular or the plural. The game would keep only the better
 * known of the two, and the other would leave the Guess pool
 */
const takesAnotherName = (
  corrected: Verdict,
  original: AcceptedVerdict,
): boolean => {
  if (!corrected.accept || corrected.displayName === original.displayName) {
    return false
  }
  const keys = new Set(spellings(corrected.displayName))
  return verdicts
    .values()
    .some(
      other =>
        other.ott !== corrected.ott &&
        other.accept &&
        keys.has(other.displayName.toLowerCase()),
    )
}

let changed = 0
await askInBatches({
  items: pending,
  batchSize: BATCH_SIZE,
  ask: batch => auditVerdicts(batch, candidates, askClaude, focus),
  onBatch: (audited, batch) => {
    for (const [index, verdict] of audited.entries()) {
      const original = batch[index]!
      if (verdict.reason !== original.reason) {
        if (takesAnotherName(verdict, original)) {
          console.log(
            `${verdict.taxonName}: kept, since another Clade has the name in its correction`,
          )
          verdicts.set(original.ott, {
            ...original,
            audited: original.audited || !focus,
          })
          continue
        }
        changed++
        console.log(`${verdict.taxonName}: ${verdict.reason}`)
      }
      verdicts.set(verdict.ott, verdict)
    }
    writeVerdicts(verdicts)
  },
})
console.log(`Corrected ${changed} verdicts`)
