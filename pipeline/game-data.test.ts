import { expect, test } from 'vitest'
import { candidate } from '../test/candidate.ts'
import {
  buildGameData,
  listPhotos,
  listPossibleAnswers,
  listSchedulable,
} from './game-data.ts'
import type { AcceptedVerdict } from './names/verdicts.ts'
import { parseDatedTree } from './tree/newick.ts'

const TREE = parseDatedTree(
  `(((Bubo_ott1:20,Strix_ott2:20)Strigiformes_ott3:40,Aquila_ott4:60)Telluraves_ott5:40,Erithacus_ott6:100)Aves_ott7;`,
)

/** Shuffles nothing, so tests can state the order */
const SCHEDULING = { keepThrough: 0, randomInt: (max: number) => max - 1 }

const accept = (
  ott: number,
  displayName: string,
  fields: Partial<AcceptedVerdict> = {},
): AcceptedVerdict => ({
  ott,
  taxonName: `Taxon ${ott}`,
  names: [],
  accept: true,
  displayName,
  aliases: [],
  answer: false,
  audited: true,
  reason: ``,
  ...fields,
})

test(`the game tree keeps accepted clades and the splits between them`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`),
      accept(4, `Eagles`),
      { ott: 6, taxonName: `Erithacus`, names: [], reason: ``, accept: false },
    ],
  })

  expect(tree).toStrictEqual({
    parents: [-1, 0, 0],
    ages: [60, 20, 0],
    otts: [0, 3, 4],
    names: [``, `Owls`, `Eagles`],
  })
})

test(`a display name two clades share gets each one's scientific name`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(2, `Robin`, { taxonName: `Strix` }),
    ],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([
    `Robin (Strix)`,
    `Robin (Erithacus)`,
  ])
})

test(`an alias two clades share, or that is a display name, is dropped`, () => {
  const {
    data: { aliases },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`, { aliases: [`Owl`, `Raptor`, `Strigiformes`] }),
      accept(4, `Eagles`, { aliases: [`raptor`, `owls`] }),
    ],
  })

  expect(aliases).toStrictEqual([[3, [`Owl`, `Strigiformes`]]])
})

test(`an alias starts with a capital letter, as a display name does`, () => {
  const {
    data: { aliases },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`, { aliases: [`owl`, `éagle owl`] })],
  })

  expect(aliases).toStrictEqual([[3, [`Owl`, `Éagle owl`]]])
})

test(`the answer pool is the accepted clades marked as answers, with their details`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, {
        taxonName: `Strigiformes`,
        rank: `order`,
        article: `Owl`,
        photo: `Owl.jpg`,
        age: 20,
        speciesCount: 2,
      }),
    ],
    verdicts: [accept(3, `Owls`, { answer: true }), accept(4, `Eagles`)],
    answerFacts: new Map([
      [3, [`They hunt at night.`]],
      [4, [`They soar over mountains.`]],
    ]),
  })

  expect(answers).toStrictEqual([
    {
      ott: 3,
      photo: { file: `Owl.jpg`, member: null },
      article: `Owl`,
      taxonName: `Strigiformes`,
      rank: `order`,
      facts: [`They hunt at night.`],
      disputedGroups: [],
    },
  ])
})

test(`an answer's namesakes may become answers, and other clades may not`, () => {
  const verdicts = [
    accept(3, `Owls`, { answer: true }),
    accept(1, `Owl`),
    accept(4, `Eagles`),
  ]

  const possible = listPossibleAnswers(verdicts).map(({ ott }) => ott)

  expect(possible.toSorted((first, second) => first - second)).toStrictEqual([
    1, 3,
  ])
})

test(`a schedulable answer's aliases leave out those another clade has in the singular or plural`, () => {
  const verdicts = [
    accept(1, `Atlantic herring`, {
      answer: true,
      aliases: [`herring`, `Clupea harengus`],
    }),
    accept(2, `Herrings`),
  ]

  const schedulable = listSchedulable(
    verdicts,
    new Map([[1, candidate(1, { rank: `genus` })]]),
    new Map(),
  )

  expect(schedulable.map(({ aliases }) => aliases)).toStrictEqual([
    [`Clupea harengus`],
  ])
})

test(`a schedulable answer keeps an alias it shares with a namesake`, () => {
  const verdicts = [
    accept(1, `Pandas`, { answer: true, aliases: [`bamboo bear`] }),
    accept(2, `Panda`, { aliases: [`bamboo bear`] }),
  ]

  const schedulable = listSchedulable(
    verdicts,
    new Map([[1, candidate(1, { rank: `genus` })]]),
    new Map(),
  )

  expect(schedulable.find(({ ott }) => ott === 1)?.aliases).toStrictEqual([
    `bamboo bear`,
  ])
})

test(`an answer without a photo shows its best-known member's`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(1, { photo: `Eagle-owl.jpg`, sitelinks: 10 }),
      candidate(2, { photo: `Tawny owl.jpg`, sitelinks: 50 }),
    ],
    verdicts: [
      accept(3, `Owls`, { answer: true }),
      accept(1, `Eagle-owls`),
      accept(2, `Wood owls`),
    ],
  })

  expect(answers).toMatchObject([
    {
      ott: 3,
      photo: {
        file: `Tawny owl.jpg`,
        member: { name: `Wood owls`, isScientific: false },
      },
    },
  ])
})

test(`an answer whose pooled members lack photos shows another member's, by its scientific name`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(1, {
        names: [`Eagle-owls`],
        taxonName: `Bubo`,
        photo: `Eagle-owl.jpg`,
      }),
    ],
    verdicts: [accept(3, `Owls`, { answer: true })],
  })

  expect(answers).toMatchObject([
    {
      ott: 3,
      photo: {
        file: `Eagle-owl.jpg`,
        member: { name: `Bubo`, isScientific: true },
      },
    },
  ])
})

test(`an alias that a shared display name also uses is dropped`, () => {
  const {
    data: { aliases },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(2, `Robin`, { taxonName: `Strix`, aliases: [`robin`, `Strix`] }),
    ],
  })

  expect(aliases).toStrictEqual([[2, [`Strix`]]])
})

test(`the schedule keeps played answers, then puts never scheduled ones first`, () => {
  const verdicts = [1, 2, 3, 4, 6].map(ott =>
    accept(ott, `Clade ${ott}`, { answer: true }),
  )

  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    keepThrough: 3,
    tree: TREE,
    candidates: [],
    verdicts,
    previous: { schedule: [4, 1, 4, 2], deployBefore: null },
  })

  expect(schedule.slice(0, 3)).toStrictEqual([4, 1, 4])
  expect(new Set(schedule.slice(3, 6))).toStrictEqual(new Set([2, 3, 6]))
  expect(schedule.slice(6, 8)).toStrictEqual([1, 4])
})

test(`every pass after the first schedules each answer once`, () => {
  const verdicts = [1, 2, 3].map(ott =>
    accept(ott, `Clade ${ott}`, { answer: true }),
  )

  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts,
  })

  expect(new Set(schedule.slice(3, 6))).toStrictEqual(new Set([1, 2, 3]))
  expect(schedule.length).toBeGreaterThan(3000)
})

test(`clades inside plants are spread among the other answers, though plants isn't in the guess pool`, () => {
  const tree = parseDatedTree(
    `((Rosa_ott1:1,Quercus_ott2:1)Plantae_ott5268475:1,(Bubo_ott3:1,Strix_ott4:1)Strigiformes_ott5:1)Eukaryota_ott6;`,
  )

  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree,
    candidates: [],
    verdicts: [1, 2, 3, 4].map(ott =>
      accept(ott, `Clade ${ott}`, { answer: true }),
    ),
  })

  expect(schedule.slice(0, 4)).toStrictEqual([3, 1, 4, 2])
})

test(`a played answer that left the guess pool stops the build`, () => {
  const build = () =>
    buildGameData({
      ...SCHEDULING,
      keepThrough: 1,
      tree: TREE,
      candidates: [],
      verdicts: [accept(1, `Bubo`, { answer: true })],
      previous: { schedule: [2], deployBefore: null },
    })

  expect(build).toThrow(`left the Guess pool`)
})

test(`of namesakes where one contains the other, only the best known stays`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 10 }),
      candidate(1, { sitelinks: 20 }),
      candidate(4, { sitelinks: 5 }),
    ],
    verdicts: [accept(3, `Owls`), accept(1, `Owls`), accept(4, `Owls`)],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([
    `Owls (Taxon 1)`,
    `Owls (Taxon 4)`,
  ])
})

test(`of clades whose names differ only as singular and plural, where one contains the other, the best known stays under both names`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 10 }),
      candidate(1, { sitelinks: 20 }),
    ],
    verdicts: [
      accept(3, `Eagle-owls`),
      accept(1, `Eagle-owl`),
      accept(4, `Eagles`),
    ],
  })

  expect(data.tree.names.filter(Boolean)).toStrictEqual([`Eagle-owl`, `Eagles`])
  expect(data.aliases).toStrictEqual([[1, [`Eagle-owls`]]])
})

test(`of namesakes where only the taxonomy puts one in the other, the best known stays under both names`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(4, { sitelinks: 10 }),
      candidate(1, { sitelinks: 20 }),
    ],
    verdicts: [accept(4, `Eagle-owls`), accept(1, `Eagle-owl`)],
    taxonLineages: new Map([[1, [4]]]),
  })

  expect(data.tree.names.filter(Boolean)).toStrictEqual([`Eagle-owl`])
  expect(data.aliases).toStrictEqual([[1, [`Eagle-owls`]]])
})

test(`the clade kept in place of a dropped namesake takes its aliases`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 20 }),
      candidate(1, { sitelinks: 10 }),
    ],
    verdicts: [
      accept(3, `Eagle-owls`),
      accept(1, `Eagle-owl`, { aliases: [`Horned owl`] }),
    ],
  })

  expect(data.aliases).toStrictEqual([[3, [`Eagle-owl`, `Horned owl`]]])
})

test(`the clade kept in place of a dropped answer is an answer`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 10 }),
      candidate(1, { sitelinks: 20 }),
    ],
    verdicts: [
      accept(3, `Eagle-owls`, { answer: true }),
      accept(1, `Eagle-owl`),
    ],
  })

  expect(new Set(schedule)).toStrictEqual(new Set([1]))
})

test(`the clade kept in place of a dropped answer is no answer when an override says no`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 10 }),
      candidate(1, { sitelinks: 20 }),
    ],
    verdicts: [
      accept(3, `Eagle-owls`, { answer: true }),
      accept(1, `Eagle-owl`),
      accept(4, `Eagles`, { answer: true }),
    ],
    overrideAnswers: new Map([[1, false]]),
  })

  expect(new Set(schedule)).toStrictEqual(new Set([4]))
})

test(`the sitelinks of a clade's article count toward which namesake is the best known`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 0 }),
      candidate(1, { sitelinks: 10 }),
    ],
    verdicts: [accept(3, `Eagle-owls`), accept(1, `Eagle-owl`)],
    articleSitelinks: new Map([[3, 80]]),
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([`Eagle-owls`])
})

test(`of namesakes known equally well through one article, the one with its own item stays`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(3, { sitelinks: 0 }),
      candidate(1, { sitelinks: 80 }),
    ],
    verdicts: [accept(3, `Eagle-owls`), accept(1, `Eagle-owl`)],
    articleSitelinks: new Map([[3, 80]]),
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([`Eagle-owl`])
})

test(`a clade stays when its better-known namesake isn't in the tree`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(6, { sitelinks: 10 })],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(99, `Robin`, { taxonName: `Erithacus` }),
    ],
    articleSitelinks: new Map([[99, 80]]),
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([`Robin`])
})

test(`of namesakes apart in the tree with one scientific name, only the best known stays`, () => {
  const {
    data: { tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(2, { taxonName: `Strix`, sitelinks: 5 }),
      candidate(6, { taxonName: `Strix`, sitelinks: 20 }),
    ],
    verdicts: [
      accept(2, `Owls`, { taxonName: `Strix` }),
      accept(6, `Owls`, { taxonName: `Strix` }),
    ],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([`Owls`])
  expect(tree.otts.filter(Boolean)).toStrictEqual([6])
})

test(`an answer whose candidate lacks an article gets the one its names lead to`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`, { answer: true })],
    articles: new Map([[3, `Owl`]]),
  })

  expect(answers).toMatchObject([{ ott: 3, article: `Owl` }])
})

test(`an answer whose scientific name the pipeline made up has none`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`, { answer: true, taxonName: `Clade of Strix and Bubo` }),
    ],
  })

  expect(answers).toMatchObject([{ ott: 3, taxonName: `` }])
})

test(`a species is an answer only when it's famous, while a group needn't be`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(1, { rank: `species`, sitelinks: 300 }),
      candidate(2, { rank: `species`, sitelinks: 20 }),
      candidate(3, { rank: `order`, sitelinks: 20 }),
    ],
    verdicts: [
      accept(1, `Eagle-owl`, { answer: true }),
      accept(2, `Tawny owl`, { answer: true }),
      accept(3, `Owls`, { answer: true }),
    ],
  })

  expect(new Set(schedule)).toStrictEqual(new Set([1, 3]))
})

test(`a species whose article is famous is an answer though its item isn't`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(1, { rank: `species`, sitelinks: 14 })],
    verdicts: [accept(1, `Eagle-owl`, { answer: true })],
    articleSitelinks: new Map([[1, 185]]),
  })

  expect(new Set(schedule)).toStrictEqual(new Set([1]))
})

test(`the dropped aliases are those two clades share or that repeat another clade's display name`, () => {
  const verdicts = [
    accept(3, `Owls`, { aliases: [`Owl`, `Raptor`, `owls`] }),
    accept(4, `Eagles`, { aliases: [`raptor`, `owls`] }),
  ]

  const { droppedAliases } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts,
  })

  expect(droppedAliases).toStrictEqual([
    { alias: `owls`, clades: [`Owls`, `Eagles`] },
    { alias: `raptor`, clades: [`Owls`, `Eagles`] },
  ])
})

test(`an answer's disputed groups are those the taxonomy puts it in but the tree doesn't`, () => {
  const {
    data: { answers },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(3, { age: 20, speciesCount: 2 })],
    verdicts: [accept(3, `Owls`, { answer: true }), accept(4, `Eagles`)],
    // Eagles don't hold owls in the tree, and 99 isn't in the Guess pool
    taxonLineages: new Map([[3, [4, 99]]]),
  })

  expect(answers).toMatchObject([{ ott: 3, disputedGroups: [4] }])
})

test.each([
  [`members apart from each other`, [1, 4], [1, 4]],
  [`its own over a lone member`, [1], [5]],
  [`no member inside another`, [1, 3, 4], [3, 4]],
  [`no member outside the clade`, [1, 4, 6], [1, 4]],
  [`each member once`, [1, 1, 4], [1, 4]],
])(`an explanation's photos show %s`, (_case, photoMembers, shown) => {
  const otts = [1, 3, 4, 5, 6]

  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: otts.map(ott => candidate(ott, { photo: `${ott}.jpg` })),
    verdicts: otts.map(ott => accept(ott, `Clade ${ott}`)),
    explanations: new Map([
      [
        5,
        {
          ott: 5,
          name: `Clade 5`,
          sentence: `Birds.`,
          shortText: `birds`,
          photoMembers,
        },
      ],
    ]),
  })

  expect(data.explanations).toStrictEqual([
    [
      5,
      {
        sentence: `Birds.`,
        shortText: `birds`,
        photos: shown.map(ott => ({ ott, file: `${ott}.jpg` })),
      },
    ],
  ])
})

test(`an explanation written for another display name is left out`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`)],
    explanations: new Map([
      [
        3,
        {
          ott: 3,
          name: `Night birds`,
          sentence: `Birds.`,
          shortText: `birds`,
          photoMembers: [],
        },
      ],
    ]),
  })

  expect(data.explanations).toStrictEqual([])
})

test(`the photo list has the guess pool's clades with photos, by name`, () => {
  const candidates = [
    candidate(3, { photo: `Owl.jpg` }),
    candidate(4, { photo: `Eagle.jpg` }),
    candidate(5),
    candidate(6, { photo: `Robin.jpg` }),
  ]
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates,
    verdicts: [accept(3, `Owls`), accept(4, `Eagles`), accept(5, `Birds`)],
  })

  const photos = listPhotos(data.tree, candidates)

  expect(photos).toStrictEqual([
    [`Eagles`, `Eagle.jpg`],
    [`Owls`, `Owl.jpg`],
  ])
})

test(`the data lists names by form, and what one member of each is`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`), accept(4, `Eagle`), accept(6, `Cotton`)],
    grammar: new Map([
      [`Owls`, { isCapitalized: false, form: `plural`, member: `an owl` }],
      [`Eagle`, { isCapitalized: false, form: `singular` }],
      [`Cotton`, { isCapitalized: false, form: `mass`, member: null }],
    ]),
  })

  expect(data).toMatchObject({
    singularNames: [4],
    massNames: [6],
    collectiveNames: [],
    members: [[3, `an owl`]],
  })
})

test(`a clade without an item is as well known as its article`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(3, { sitelinks: 10 }), candidate(4)],
    verdicts: [accept(3, `Owls`), accept(4, `Eagles`)],
    articleSitelinks: new Map([[4, 50]]),
  })

  expect(data.fame).toStrictEqual([4, 3])
})

test(`an explanation without a photo or photo members shows its best-known member`, () => {
  const { data } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(1, { photo: `1.jpg`, sitelinks: 5 }),
      candidate(4, { photo: `4.jpg`, sitelinks: 9 }),
      candidate(5),
    ],
    verdicts: [1, 4, 5].map(ott => accept(ott, `Clade ${ott}`)),
    explanations: new Map([
      [
        5,
        {
          ott: 5,
          name: `Clade 5`,
          sentence: `Birds.`,
          shortText: `birds`,
          photoMembers: [],
        },
      ],
    ]),
  })

  expect(data.explanations).toMatchObject([
    [5, { photos: [{ ott: 4, file: `4.jpg` }] }],
  ])
})

test(`an answer that lost its trial leaves the schedule, though not the guess pool`, () => {
  const {
    data: { schedule, tree },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [1, 2].map(ott => accept(ott, `Clade ${ott}`, { answer: true })),
    trials: new Map([
      [
        1,
        {
          name: `Clade 1`,
          aliases: [],
          votesAgainst: 2,
          votesForPlainerName: 0,
        },
      ],
      [
        2,
        {
          name: `Clade 2`,
          aliases: [],
          votesAgainst: 1,
          votesForPlainerName: 0,
        },
      ],
    ]),
  })

  expect(new Set(schedule)).toStrictEqual(new Set([2]))
  expect(tree.otts).toContain(1)
})

test.each([
  { cladesInside: 299, marks: [], isAnswer: true },
  { cladesInside: 300, marks: [], isAnswer: false },
  { cladesInside: 300, marks: [[1000, true]], isAnswer: true },
] satisfies {
  cladesInside: number
  marks: [number, boolean][]
  isAnswer: boolean
}[])(
  `a clade holding $cladesInside others with marks $marks by hand is an answer: $isAnswer`,
  ({ cladesInside, marks, isAnswer }) => {
    const members = Array.from(
      { length: cladesInside },
      (_, index) => index + 1,
    )
    const tips = members.map(ott => `Tip_ott${ott}:1`).join(`,`)

    const {
      data: { schedule },
    } = buildGameData({
      ...SCHEDULING,
      tree: parseDatedTree(`(${tips})Plantae_ott1000;`),
      candidates: [],
      verdicts: [
        accept(1000, `Plants`, { answer: true }),
        ...members.map(ott => accept(ott, `Plant ${ott}`)),
      ],
      overrideAnswers: new Map<number, boolean>(marks),
    })

    expect(schedule.includes(1000)).toBe(isAnswer)
  },
)

test(`an answer marked yes by hand stays though it lost its trial`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [1, 2].map(ott => accept(ott, `Clade ${ott}`, { answer: true })),
    trials: new Map([
      [
        1,
        {
          name: `Clade 1`,
          aliases: [],
          votesAgainst: 3,
          votesForPlainerName: 0,
        },
      ],
    ]),
    overrideAnswers: new Map([[1, true]]),
  })

  expect(new Set(schedule)).toStrictEqual(new Set([1, 2]))
})

test(`a kept answer that lost its trial is replaced only after the puzzles that may be served`, () => {
  const {
    data: { schedule },
  } = buildGameData({
    ...SCHEDULING,
    keepThrough: 3,
    servedThrough: 1,
    tree: TREE,
    candidates: [],
    verdicts: [1, 2, 3, 4].map(ott =>
      accept(ott, `Clade ${ott}`, { answer: true }),
    ),
    previous: { schedule: [1, 1, 2], deployBefore: null },
    trials: new Map([
      [
        1,
        {
          name: `Clade 1`,
          aliases: [],
          votesAgainst: 3,
          votesForPlainerName: 0,
        },
      ],
    ]),
  })

  expect(schedule[0]).toBe(1)
  expect([3, 4]).toContain(schedule[1])
  expect(schedule[2]).toBe(2)
})

test.each([
  {
    scenario: `replaced now`,
    votesAgainst: 3,
    deployBefore: null,
    expected: 2,
  },
  {
    scenario: `replaced by an earlier build`,
    votesAgainst: 0,
    deployBefore: 3,
    expected: 3,
  },
  {
    scenario: `replaced and already served`,
    votesAgainst: 0,
    deployBefore: 0,
    expected: null,
  },
])(
  `with an answer $scenario, the data is to deploy before puzzle $expected`,
  ({ votesAgainst, deployBefore, expected }) => {
    const { data } = buildGameData({
      ...SCHEDULING,
      keepThrough: 3,
      servedThrough: 1,
      tree: TREE,
      candidates: [],
      verdicts: [1, 2, 3].map(ott =>
        accept(ott, `Clade ${ott}`, { answer: true }),
      ),
      previous: { schedule: [1, 1, 2], deployBefore },
      trials: new Map([
        [
          1,
          {
            name: `Clade 1`,
            aliases: [],
            votesAgainst,
            votesForPlainerName: 0,
          },
        ],
      ]),
    })

    expect(data.deployBefore).toBe(expected)
  },
)
