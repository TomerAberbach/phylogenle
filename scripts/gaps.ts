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

// Each lowercased name's nodes, by the node's name or, from `synonyms`, by
// another name of the node's taxon. A name that names a node matches only by
// node names, since another taxon may list it as a synonym
const indexNodesByName = (
  tree: DatedTree,
  synonyms: ReadonlyMap<number, string[]>,
): Map<string, number[]> => {
  const byName = new Map<string, number[]>()
  for (const [node, name] of tree.names.entries()) {
    if (name) {
      const key = name.toLowerCase()
      byName.set(key, [...(byName.get(key) ?? []), node])
    }
  }
  const bySynonym = new Map<string, number[]>()
  for (const [node, ott] of tree.otts.entries()) {
    for (const synonym of synonyms.get(ott) ?? []) {
      const key = synonym.toLowerCase()
      const named = bySynonym.get(key) ?? []
      if (!byName.has(key) && !named.includes(node)) {
        bySynonym.set(key, [...named, node])
      }
    }
  }
  return new Map([...byName, ...bySynonym])
}

// The node a name names, when it names exactly one
const findNamedNode = (
  nodesByName: ReadonlyMap<string, number[]>,
  name: string,
): number | undefined => {
  const nodes = nodesByName.get(name.toLowerCase())
  return nodes?.length === 1 ? nodes[0] : undefined
}

// The most recent common ancestor of the members the tree has, and their names
// on the tree. A group needs two of its members, and a species its one
const findMembersAncestor = (
  tree: DatedTree,
  depths: Int32Array,
  nodesByName: ReadonlyMap<string, number[]>,
  members: string[],
): { node: number; members: string[] } | undefined => {
  const nodes = members
    .map(member => findNamedNode(nodesByName, member))
    .filter(node => node !== undefined)
  return nodes.length === 0 || nodes.length < Math.min(2, members.length)
    ? undefined
    : {
        node: nodes.reduce((ancestor, node) =>
          findCommonAncestor(tree, depths, ancestor, node),
        ),
        members: nodes.map(node => tree.names[node]!),
      }
}

// Suggests each group's name for a node: the one its first matching
// scientific name names, or else its members' common ancestor. A scientific
// name matches the nodes it names that hold the group's members, such as
// Theria's node in the mammals and not the moth genus's. Where they're nested,
// as a genus and its namesake subgenus are, it matches the outermost. Names
// also match through the taxonomy's `synonyms`, by OTT. An unnamed ancestor
// gets the next ID after `lastOtt`, and the suggestion records its members by
// their names on the tree
export const suggestNames = (
  tree: DatedTree,
  groups: WellKnownGroup[],
  lastOtt: number,
  synonyms: ReadonlyMap<number, string[]> = new Map(),
): { suggestions: SuggestedName[]; unmatched: WellKnownGroup[] } => {
  const nodesByName = indexNodesByName(tree, synonyms)
  const depths = computeDepths(tree)
  const isAncestor = (ancestor: number, node: number) =>
    findCommonAncestor(tree, depths, ancestor, node) === ancestor
  const suggestions: SuggestedName[] = []
  const unmatched: WellKnownGroup[] = []
  let nextOtt = Math.max(lastOtt, FIRST_SUGGESTED_OTT - 1) + 1
  for (const group of groups) {
    const ancestor = findMembersAncestor(
      tree,
      depths,
      nodesByName,
      group.members,
    )
    const findTaxonNode = (scientificName: string) => {
      const holding = (
        nodesByName.get(scientificName.toLowerCase()) ?? []
      ).filter(
        node => ancestor === undefined || isAncestor(node, ancestor.node),
      )
      const outermost = holding.filter(node =>
        holding.every(other => isAncestor(node, other)),
      )
      return outermost.length === 1 ? outermost[0] : undefined
    }
    const node =
      group.scientificNames
        .map(findTaxonNode)
        .find(found => found !== undefined) ?? ancestor?.node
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
        members: ancestor!.members,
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
  const nodesByName = indexNodesByName(tree, new Map())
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
    )?.node
    if (node !== undefined && !tree.otts[node]) {
      tree.otts[node] = suggestion.ott
      tree.names[node] = `Clade of ${suggestion.members.join(` and `)}`
    }
  }
}
