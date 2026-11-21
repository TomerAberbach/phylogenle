import { computeDepths, findCommonAncestor } from '../../app/game/tree.ts'
import { isAncestor } from '../tree/dated-tree.ts'
import type { DatedTree } from '../tree/dated-tree.ts'
import type { WellKnownGroup } from './well-known-groups.ts'

/** Whether the pipeline made up the scientific name */
export const isMadeUpName = (name: string): boolean =>
  name.startsWith(MADE_UP_NAME_PREFIX)

/**
 * The groups no Guess name matches, in the singular or the plural, leaving
 * out a group whose name is only scientific, which a Candidate never keeps as
 * a common name
 */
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

/**
 * Suggests each group's name for a node: the one its first matching
 * scientific name names, or else its members' common ancestor. A scientific
 * name matches the nodes it names that hold the group's members, such as
 * Theria's node in the mammals and not the moth genus's. Where they're nested,
 * as a genus and its namesake subgenus are, it matches the outermost. Names
 * also match through the taxonomy's `synonyms`, by OTT. An unnamed ancestor
 * gets the next ID after `lastOtt`, and the Suggested name records its members
 * by their names on the tree. A group whose members meet at an unnamed node an
 * earlier group took is unmatched, since a node gets one name
 */
export const suggestNames = (
  tree: DatedTree,
  groups: WellKnownGroup[],
  lastOtt: number,
  synonyms: ReadonlyMap<number, string[]>,
): { suggestedNames: SuggestedName[]; unmatched: WellKnownGroup[] } => {
  const nodesByName = indexNodesByName(
    tree,
    groups.flatMap(({ scientificNames, members }) => [
      ...scientificNames,
      ...members,
    ]),
    synonyms,
  )
  const depths = computeDepths(tree)
  const suggestedNames: SuggestedName[] = []
  const unmatched: WellKnownGroup[] = []
  let nextOtt = Math.max(lastOtt, FIRST_SUGGESTED_OTT - 1) + 1
  // An unnamed node gets one Suggested name, since the tree gives a node one
  const placedUnnamed = new Set<number>()
  for (const group of groups) {
    const ancestor = findMembersAncestor(
      tree,
      depths,
      nodesByName,
      group.members,
    )
    const node =
      group.scientificNames
        .map(scientificName =>
          findTaxonNode(
            tree,
            depths,
            nodesByName,
            scientificName,
            ancestor?.node,
          ),
        )
        .find(found => found !== undefined) ?? ancestor?.node
    if (node === undefined || placedUnnamed.has(node)) {
      unmatched.push(group)
    } else if (tree.otts[node]) {
      suggestedNames.push({
        ott: tree.otts[node],
        taxonName: tree.names[node]!,
        name: group.name,
      })
    } else {
      placedUnnamed.add(node)
      suggestedNames.push({
        ott: nextOtt++,
        members: ancestor!.members,
        name: group.name,
      })
    }
  }
  return { suggestedNames, unmatched }
}

/**
 * Names each unnamed node that Suggested names place by members, with its
 * suggested ID. Its name lists the members, since the taxonomy has none.
 * Throws when a Suggested name's members no longer meet at an unnamed node,
 * such as after a Tree patch, since its Clade would drop out of the game
 */
export const nameSuggestedClades = (
  tree: DatedTree,
  suggestedNames: SuggestedName[],
): void => {
  const placedByMembers = suggestedNames.filter(
    suggestedName => `members` in suggestedName,
  )
  const nodesByName = indexNodesByName(
    tree,
    placedByMembers.flatMap(({ members }) => members),
    new Map(),
  )
  const depths = computeDepths(tree)
  for (const { ott, name, members } of placedByMembers) {
    const node = findMembersAncestor(tree, depths, nodesByName, members)?.node
    if (node === undefined) {
      throw new Error(
        `The tree lacks members of the Suggested name ${name} (OTT ${ott}) among ${members.join(`, `)}`,
      )
    }
    if (tree.otts[node]) {
      throw new Error(
        `The members of the Suggested name ${name} (OTT ${ott}) meet at ${tree.names[node]} (OTT ${tree.otts[node]}), which already has a name`,
      )
    }
    tree.otts[node] = ott
    tree.names[node] = `${MADE_UP_NAME_PREFIX}${members.join(` and `)}`
  }
}

/**
 * Starts the scientific name the pipeline makes up for a clade with a
 * Suggested name and no name in the taxonomy
 */
const MADE_UP_NAME_PREFIX = `Clade of `

/** The spellings of a name in the singular and the plural, lowercased */
export const spellings = (name: string): string[] => {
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

/**
 * The nodes of each of `names`, lowercased, by the node's name or, from
 * `synonyms`, by another name of the node's taxon. A name that names a node
 * matches only by node names, since another taxon may list it as a synonym
 */
const indexNodesByName = (
  tree: DatedTree,
  names: Iterable<string>,
  synonyms: ReadonlyMap<number, string[]>,
): Map<string, number[]> => {
  const wanted = new Set(Iterator.from(names).map(name => name.toLowerCase()))
  const nodesByName = new Map<string, number[]>()
  for (let node = 0; node < tree.names.length; node++) {
    const key = tree.names[node]!.toLowerCase()
    if (key && wanted.has(key)) {
      addNode(nodesByName, key, node)
    }
  }
  const nodeNames = new Set(nodesByName.keys())
  for (const [node, ott] of tree.otts.entries()) {
    for (const synonym of synonyms.get(ott) ?? []) {
      const key = synonym.toLowerCase()
      if (
        wanted.has(key) &&
        !nodeNames.has(key) &&
        !nodesByName.get(key)?.includes(node)
      ) {
        addNode(nodesByName, key, node)
      }
    }
  }
  return nodesByName
}

const addNode = (
  nodesByName: Map<string, number[]>,
  key: string,
  node: number,
): void => {
  const nodes = nodesByName.get(key)
  if (nodes) {
    nodes.push(node)
  } else {
    nodesByName.set(key, [node])
  }
}

export const FIRST_SUGGESTED_OTT = 100_000_000

/**
 * The most recent common ancestor of the members the tree has, and their names
 * on the tree. A group needs two of its members, and a species its one
 */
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

/** The node a name names, when it names exactly one */
const findNamedNode = (
  nodesByName: ReadonlyMap<string, number[]>,
  name: string,
): number | undefined => {
  const nodes = nodesByName.get(name.toLowerCase())
  return nodes?.length === 1 ? nodes[0] : undefined
}

/**
 * The outermost node a scientific name names among those that hold
 * `membersAncestor`, when there's exactly one
 */
const findTaxonNode = (
  tree: DatedTree,
  depths: Int32Array,
  nodesByName: ReadonlyMap<string, number[]>,
  scientificName: string,
  membersAncestor: number | undefined,
): number | undefined => {
  const holding = (nodesByName.get(scientificName.toLowerCase()) ?? []).filter(
    node =>
      membersAncestor === undefined ||
      isAncestor(tree, depths, node, membersAncestor),
  )
  const outermost = holding.filter(node =>
    holding.every(other => isAncestor(tree, depths, node, other)),
  )
  return outermost.length === 1 ? outermost[0] : undefined
}

/**
 * A common name Claude suggested for a node of the Dated tree that lacks it,
 * which the node's Verdict then judges. The node is a taxon's, such as
 * Pinidae's for `Conifers`, or the most recent common ancestor of members,
 * such as seals' and walruses' for `Pinnipeds`, which the tree leaves unnamed.
 * Such a node gets an ID from `FIRST_SUGGESTED_OTT` up
 */
export type SuggestedName = { ott: number; name: string } & (
  { taxonName: string } | { members: string[] }
)
