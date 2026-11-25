import type { GameTree } from '../app/game/tree.ts'

/**
 * The OTTs of the tree's named Clades, in the order to suggest them. A group
 * suggests best, then a species, then a name that is itself a list or holds a
 * scientific name, such as "Hedgehogs and gymnures" or "Robin (Erithacus)",
 * and last a scientific name, which a player without a common name to go on
 * can't place. Alike names go best known first
 */
export const rankByFame = (
  { otts, names }: Pick<GameTree, `otts` | `names`>,
  {
    sitelinksOf,
    isSpecies,
    isScientific,
  }: {
    sitelinksOf: (ott: number) => number
    isSpecies: (ott: number) => boolean
    /** Whether the Clade's Display name is its scientific name */
    isScientific: (ott: number) => boolean
  },
): number[] => {
  const tierOf = (ott: number, name: string): number => {
    if (isScientific(ott)) {
      return 0
    }
    if (/\band\b|\(/u.test(name)) {
      return 1
    }
    return isSpecies(ott) ? 2 : 3
  }
  return otts
    .map((ott, node) => ({
      ott,
      tier: tierOf(ott, names[node]!),
      sitelinks: sitelinksOf(ott),
    }))
    .filter(({ ott }) => ott)
    .toSorted(
      (first, second) =>
        second.tier - first.tier || second.sitelinks - first.sitelinks,
    )
    .map(({ ott }) => ott)
}
