import type { GameData } from '../../app/game/game.ts'
import { indexNodesByOtt } from '../../app/game/tree.ts'
import type { DatedTree } from '../tree/dated-tree.ts'
import { isMadeUpName } from './gaps.ts'
import type { Verdict } from './verdicts.ts'

/**
 * The scientific name and rank to show for a Clade, reviewed because the
 * Wikidata name differed from the Dated tree's. Anyone can edit Wikidata, so a
 * reviewed name also stops a later edit from reaching the game
 */
export type ReviewedTaxonName = {
  ott: number
  taxonName: string
  rank: string
  /**
   * The English Wikipedia article's title, when the Wikidata item that gave
   * the wrong name also gave the wrong article
   */
  article?: string
  reason: string
}

/**
 * Replaces each Verdict's scientific name with the reviewed one. The
 * Candidates have them already, but a Verdict keeps the name from its review,
 * which may predate the reviewed one
 */
export const applyReviewedTaxonNames = (
  verdicts: Verdict[],
  reviewed: ReviewedTaxonName[],
): Verdict[] => {
  const reviewedByOtt = new Map(reviewed.map(name => [name.ott, name]))
  return verdicts.map(verdict => {
    const name = reviewedByOtt.get(verdict.ott)
    return name ? { ...verdict, taxonName: name.taxonName } : verdict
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
