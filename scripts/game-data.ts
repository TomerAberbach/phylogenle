import type { GameData } from '../app/game.ts'
import type { Candidate } from './candidates.ts'
import { induceSubtree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import type { Verdict } from './verdicts.ts'

// Builds the game's data from the accepted Verdicts: the Dated tree pruned to
// the Guess pool and the splits between its Clades, every name players may
// type, and the Answer pool
export const buildGameData = ({
  tree,
  candidates,
  verdicts,
}: {
  tree: DatedTree
  candidates: Candidate[]
  verdicts: Verdict[]
}): GameData => {
  const accepted = new Map(
    verdicts
      .filter(({ accept }) => accept)
      .map(verdict => [verdict.ott, verdict]),
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  const displayNames = disambiguate(
    [...subtree.otts].filter(ott => accepted.has(ott)),
    accepted,
  )

  const isPooled = (ott: number) => displayNames.has(ott)
  const otts = [...subtree.otts].map(ott => (isPooled(ott) ? ott : 0))
  const imagesByOtt = new Map(candidates.map(({ ott, image }) => [ott, image]))

  return {
    tree: {
      parents: [...subtree.parents],
      ages: [...subtree.ages].map(age => Math.round(age * 100) / 100),
      otts,
      names: otts.map(ott => (ott ? displayNames.get(ott)! : ``)),
    },
    aliases: listUniqueAliases(otts.filter(Boolean), accepted, displayNames),
    answers: otts
      .filter(ott => ott && accepted.get(ott)!.answer)
      .map(ott => ({ ott, image: imagesByOtt.get(ott) ?? `` })),
  }
}

// Gives each Clade its display name, adding the scientific name to names that
// more than one Clade has, such as `Robin (Erithacus rubecula)`
const disambiguate = (
  otts: number[],
  verdicts: ReadonlyMap<number, Verdict>,
): Map<number, string> => {
  const counts = new Map<string, number>()
  for (const ott of otts) {
    const key = verdicts.get(ott)!.displayName.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Map(
    otts.map(ott => {
      const { displayName, taxonName } = verdicts.get(ott)!
      return [
        ott,
        counts.get(displayName.toLowerCase())! > 1
          ? `${displayName} (${taxonName})`
          : displayName,
      ]
    }),
  )
}

// Keeps the aliases that mean one Clade, and drops any that repeats a display
// name, so typing a name never means two things
const listUniqueAliases = (
  otts: number[],
  verdicts: ReadonlyMap<number, Verdict>,
  displayNames: ReadonlyMap<number, string>,
): [number, string[]][] => {
  const taken = new Set(displayNames.values().map(name => name.toLowerCase()))
  const owners = new Map<string, Set<number>>()
  for (const ott of otts) {
    for (const alias of verdicts.get(ott)!.aliases) {
      const key = alias.trim().toLowerCase()
      owners.set(key, (owners.get(key) ?? new Set()).add(ott))
    }
  }
  return otts
    .map((ott): [number, string[]] => {
      const seen = new Set<string>()
      const aliases = verdicts.get(ott)!.aliases.filter(alias => {
        const key = alias.trim().toLowerCase()
        const isUnique =
          key !== `` &&
          !taken.has(key) &&
          owners.get(key)!.size === 1 &&
          !seen.has(key)
        seen.add(key)
        return isUnique
      })
      return [ott, aliases.map(alias => alias.trim())]
    })
    .filter(([, aliases]) => aliases.length > 0)
}
