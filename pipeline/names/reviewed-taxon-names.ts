import type { GameData } from '../../app/game/game.ts'
import { indexNodesByOtt } from '../../app/game/tree.ts'
import type { DatedTree } from '../tree/dated-tree.ts'
import { isMadeUpName } from './gaps.ts'

/**
 * The scientific name and rank to show for a Clade, reviewed because the
 * Wikidata name differed from the Dated tree's. Anyone can edit Wikidata, so a
 * reviewed name also stops a later edit from reaching the game
 */
export type ReviewedTaxonName = {
  ott: number
  taxonName: string
  rank: string
  reason: string
}

/** Replaces the scientific name, and the rank where there is one, with the reviewed ones */
export const applyReviewedTaxonNames = <
  T extends { ott: number; taxonName: string },
>(
  items: T[],
  reviewed: ReviewedTaxonName[],
): T[] => {
  const reviewedByOtt = new Map(reviewed.map(name => [name.ott, name]))
  return items.map(item => {
    const name = reviewedByOtt.get(item.ott)
    if (!name) {
      return item
    }
    return `rank` in item
      ? { ...item, taxonName: name.taxonName, rank: name.rank }
      : { ...item, taxonName: name.taxonName }
  })
}

/**
 * The Answers whose scientific name differs from the Dated tree's name for
 * their node and has no review, such as one a Wikidata vandal changed
 */
export const listUnreviewedTaxonNames = (
  tree: DatedTree,
  answers: GameData[`answers`],
  reviewed: ReviewedTaxonName[],
): { ott: number; taxonName: string; treeName: string }[] => {
  const reviewedOtts = new Set(reviewed.map(({ ott }) => ott))
  const nodesByOtt = indexNodesByOtt(tree.otts)
  return answers
    .filter(({ ott, taxonName }) => taxonName && !reviewedOtts.has(ott))
    .map(({ ott, taxonName }) => {
      const node = nodesByOtt.get(ott)
      return {
        ott,
        taxonName,
        treeName: node === undefined ? `` : tree.names[node]!,
      }
    })
    .filter(
      ({ taxonName, treeName }) =>
        treeName && !isMadeUpName(treeName) && treeName !== taxonName,
    )
}
