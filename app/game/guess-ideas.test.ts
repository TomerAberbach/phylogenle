import { expect, test } from 'vitest'
import { parseGameTree } from '../../test/game-tree.ts'
import { createIdeaLister, drawIdeas } from './guess-ideas.ts'
import { indexNodesByOtt } from './tree.ts'

const listIdeas = ({
  newick,
  group,
  fame,
  ruledOut = [],
  guessed = [],
}: {
  newick: string
  group: number
  /** The OTTs, best known first */
  fame: number[]
  ruledOut?: number[]
  guessed?: number[]
}): number[] => {
  const tree = parseGameTree(newick)
  const nodes = indexNodesByOtt(tree.otts)
  const toNodes = (otts: number[]) => new Set(otts.map(ott => nodes.get(ott)!))
  return createIdeaLister(
    tree,
    new Map(fame.map((ott, rank) => [nodes.get(ott)!, rank])),
  )({
    group: nodes.get(group)!,
    ruledOut: toNodes(ruledOut),
    guessed: toNodes(guessed),
  }).map(node => tree.otts[node]!)
}

const AMNIOTES = `(((((Owls_ott1:10,Eagles_ott2:10)Birds_ott3:200,Turtles_ott4:210)mrcaott3ott4:50,Snakes_ott5:260)Reptiles_ott6:50,Humans_ott7:310)Amniotes_ott8:40,Sharks_ott9:350)Vertebrates_ott10;`

test(`ideas come from each of the group's oldest branches first`, () => {
  const ideas = listIdeas({
    newick: AMNIOTES,
    group: 8,
    fame: [3, 1, 2, 4, 5, 7, 6, 8, 9, 10],
  })

  expect(new Set(ideas.slice(0, 4))).toStrictEqual(new Set([3, 4, 5, 7]))
})

test(`a branch gives its best-known members in order`, () => {
  const ideas = listIdeas({
    newick: `(((Lion_ott1:5,Tiger_ott2:5)Big_cats_ott3:10,Lynxes_ott4:15,Ocelot_ott5:15,Caracal_ott6:15)Cat_family_ott7:20,Dogs_ott8:35)Carnivorans_ott9;`,
    group: 7,
    fame: [2, 3, 1, 4, 5, 6, 7, 8, 9],
  })

  expect(ideas.filter(ott => ott <= 3)).toStrictEqual([2, 3, 1])
})

test(`ideas leave out ruled-out clades, their members, and guessed clades`, () => {
  const ideas = listIdeas({
    newick: AMNIOTES,
    group: 8,
    fame: [3, 1, 2, 4, 5, 7, 6, 8, 9, 10],
    ruledOut: [3],
    guessed: [1, 4],
  })

  expect(new Set(ideas)).toStrictEqual(new Set([5, 7]))
})

test(`a group with everything ruled out or guessed has no ideas`, () => {
  const ideas = listIdeas({
    newick: `(Lion_ott1:5,Tiger_ott2:5)Big_cats_ott3;`,
    group: 3,
    fame: [1, 2, 3],
    ruledOut: [1],
    guessed: [2],
  })

  expect(ideas).toStrictEqual([])
})

test(`ideas from the whole tree start with the big groups`, () => {
  const ideas = listIdeas({
    newick: AMNIOTES,
    group: 10,
    fame: [8, 6, 3, 1, 2, 4, 5, 7, 9, 10],
  })

  expect(ideas[0]).toBe(8)
})

test(`ideas from the whole tree include a top group too small to be a branch`, () => {
  const branchOf = (first: number) =>
    `(${Array.from({ length: 60 }, (_, index) => `S${first + index}_ott${first + index}:10`).join(`,`)})G${first + 60}_ott${first + 60}:20`
  const fame = Array.from({ length: 122 }, (_, index) => 100 + index)

  const ideas = listIdeas({
    newick: `(Archaea_ott1:30,(${branchOf(100)},${branchOf(161)})Eukaryotes_ott2:10)Life_ott3;`,
    group: 3,
    // The small group is also the least known
    fame: [...fame, 2, 3, 1],
  })

  expect(ideas).toContain(1)
})

/** Twelve nodes */
const SHORTLIST = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const OTTS = SHORTLIST.map(node => 1000 + node)

test(`three ideas are drawn, the same ones for the same guesses`, () => {
  const draw = () =>
    drawIdeas({ shortlist: SHORTLIST, otts: OTTS, guessOtts: [100, 200] })

  const ideas = draw()

  expect(ideas).toHaveLength(3)
  expect(draw()).toStrictEqual(ideas)
})

test(`different guesses draw different ideas`, () => {
  const draws = [1, 2, 3, 4, 5].map(guess =>
    drawIdeas({ shortlist: SHORTLIST, otts: OTTS, guessOtts: [guess] }).join(
      ` `,
    ),
  )

  expect(new Set(draws).size).toBeGreaterThan(1)
})

test(`a clade's node doesn't change which ideas are drawn`, () => {
  const draw = (nodes: number[], otts: number[]) =>
    drawIdeas({ shortlist: nodes, otts, guessOtts: [100] }).map(
      node => otts[node]!,
    )
  const shifted = SHORTLIST.map(node => node + 1)

  const ideas = draw(SHORTLIST, OTTS)

  expect(draw(shifted, [999, ...OTTS])).toStrictEqual(ideas)
})
