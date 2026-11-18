import { computeDepths, findCommonAncestor } from '../app/tree.ts'
import type { DatedTree } from './dated-tree.ts'

// A group or organism players would guess, with the scientific names that
// cover it, best first, and species from both sides of its oldest split,
// whose most recent common ancestor is the group
export type WellKnownGroup = {
  name: string
  scientificNames: string[]
  members: string[]
}

// A common name Claude suggested for a node of the Dated tree that lacks it,
// which the node's Verdict then judges. The node is a taxon's, such as
// Pinidae's for `Conifers`, or the most recent common ancestor of members,
// such as seals' and walruses' for `Pinnipeds`, which the tree leaves unnamed.
// Such a node gets an ID from `FIRST_SUGGESTED_OTT` up
export type SuggestedName = { ott: number; name: string } & (
  { taxonName: string } | { members: string[] }
)

export const FIRST_SUGGESTED_OTT = 100_000_000

// The spellings of a name in the singular and the plural, lowercased
const spellings = (name: string): string[] => {
  const lower = name.trim().toLowerCase()
  return [
    lower,
    `${lower}s`,
    `${lower}es`,
    lower.replace(/s$/u, ``),
    lower.replace(/es$/u, ``),
    lower.replace(/ies$/u, `y`),
    lower.replace(/y$/u, `ies`),
  ]
}

// The groups no Guess name matches, in the singular or the plural, leaving
// out a group whose name is only scientific, which a Candidate never keeps as
// a common name
export const findMissingGroups = (
  groups: WellKnownGroup[],
  guessNames: Iterable<string>,
): WellKnownGroup[] => {
  const known = new Set(
    Iterator.from(guessNames).map(name => name.toLowerCase()),
  )
  return groups.filter(
    ({ name, scientificNames }) =>
      !spellings(name).some(spelling => known.has(spelling)) &&
      !scientificNames.some(
        scientificName => scientificName.toLowerCase() === name.toLowerCase(),
      ),
  )
}

// Each lowercased name's nodes
const indexNodesByName = (tree: DatedTree): Map<string, number[]> => {
  const nodes = new Map<string, number[]>()
  for (const [node, name] of tree.names.entries()) {
    if (name) {
      const key = name.toLowerCase()
      const named = nodes.get(key) ?? []
      named.push(node)
      nodes.set(key, named)
    }
  }
  return nodes
}

// The node a name names, when it names exactly one
const findNamedNode = (
  nodesByName: ReadonlyMap<string, number[]>,
  name: string,
): number | undefined => {
  const nodes = nodesByName.get(name.toLowerCase())
  return nodes?.length === 1 ? nodes[0] : undefined
}

// The most recent common ancestor of the members, when each names one node
const findMembersAncestor = (
  tree: DatedTree,
  depths: Int32Array,
  nodesByName: ReadonlyMap<string, number[]>,
  members: string[],
): number | undefined => {
  const nodes = members.map(member => findNamedNode(nodesByName, member))
  return nodes.length === 0 || nodes.includes(undefined)
    ? undefined
    : (nodes as number[]).reduce((ancestor, node) =>
        findCommonAncestor(tree, depths, ancestor, node),
      )
}

// Suggests each group's name for a node: the one its first matching
// scientific name names, when that node holds the group's members, or else
// its members' common ancestor. A name
// matches when it names exactly one node, so a name two kingdoms share
// matches neither. An unnamed ancestor gets the next ID after `lastOtt`
export const suggestNames = (
  tree: DatedTree,
  groups: WellKnownGroup[],
  lastOtt: number,
): { suggestions: SuggestedName[]; unmatched: WellKnownGroup[] } => {
  const nodesByName = indexNodesByName(tree)
  const depths = computeDepths(tree)
  const suggestions: SuggestedName[] = []
  const unmatched: WellKnownGroup[] = []
  let nextOtt = Math.max(lastOtt, FIRST_SUGGESTED_OTT - 1) + 1
  for (const group of groups) {
    const membersAncestor = findMembersAncestor(
      tree,
      depths,
      nodesByName,
      group.members,
    )
    // A homonym's node, such as the moth genus Anthophila's for bees, lacks
    // the group's members
    const holdsMembers = (node: number) =>
      membersAncestor === undefined ||
      findCommonAncestor(tree, depths, node, membersAncestor) === node
    const node =
      group.scientificNames
        .map(scientificName => findNamedNode(nodesByName, scientificName))
        .find(found => found !== undefined && holdsMembers(found)) ??
      membersAncestor
    if (node === undefined) {
      unmatched.push(group)
    } else if (tree.otts[node]) {
      suggestions.push({
        ott: tree.otts[node],
        taxonName: tree.names[node]!,
        name: group.name,
      })
    } else {
      suggestions.push({
        ott: nextOtt++,
        members: group.members,
        name: group.name,
      })
    }
  }
  return { suggestions, unmatched }
}

// Names each unnamed node that suggested names place by members, with its
// suggested ID. Its name lists the members, since the taxonomy has none
export const nameSuggestedClades = (
  tree: DatedTree,
  suggestions: SuggestedName[],
): void => {
  const nodesByName = indexNodesByName(tree)
  const depths = computeDepths(tree)
  for (const suggestion of suggestions) {
    if (!(`members` in suggestion)) {
      continue
    }
    const node = findMembersAncestor(
      tree,
      depths,
      nodesByName,
      suggestion.members,
    )
    if (node !== undefined && !tree.otts[node]) {
      tree.otts[node] = suggestion.ott
      tree.names[node] = `Clade of ${suggestion.members.join(` and `)}`
    }
  }
}
