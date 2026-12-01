import { expect, test } from 'vitest'
import { parseGameTree } from '../../test/game-tree.ts'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import { createGame } from './game.ts'
import type { GameData, PuzzleView } from './game.ts'

const FIRST_PUZZLE = toPuzzleNumber(1)!

/** One Answer, so every Puzzle's Answer is owls */
const DATA: GameData = {
  tree: parseGameTree(
    `(((Owls_ott1:62,Eagles_ott2:62)mrcaott1ott2:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
  ),
  aliases: [[1, [`owl`, `Strigiformes`]]],
  capitalizedNames: [],
  scientificNames: [],
  species: [],
  collectiveNames: [],
  singularNames: [],
  massNames: [],
  members: [[5, `a land bird`]],
  articles: [[4, `Parrot`]],
  explanations: [
    [
      4,
      {
        sentence: `Bright birds that can mimic speech.`,
        shortText: `macaws, parakeets`,
        photos: [{ ott: 4, file: `Parrot.jpg` }],
      },
    ],
  ],
  fame: [2, 4, 1, 6, 5, 7],
  bestKnown: [2, 4, 1, 6, 5, 7],
  answers: [
    {
      ott: 1,
      photo: { file: `Owl.jpg`, member: null },
      article: `Owl`,
      taxonName: `Strigiformes`,
      rank: `order`,
      disputedGroups: [],
      facts: [`They hunt at night.`, `They can turn their heads far around.`],
    },
  ],
  schedule: [1],
  deployBefore: null,
}

/** The same tree with kestrels, so three Clades are left once parrots are ruled out */
const KESTRELS_DATA: GameData = {
  ...DATA,
  tree: parseGameTree(
    `(((Owls_ott1:62,Eagles_ott2:62,Kestrels_ott8:62)mrcaott1ott2:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
  ),
  fame: [2, 4, 1, 6, 5, 7, 8],
}

/** The same tree as `DATA`'s, with Land birds, which holds owls, eagles, and parrots, as the Answer */
const LAND_BIRDS_DATA: GameData = {
  ...DATA,
  answers: [{ ...DATA.answers[0]!, ott: 5 }],
  schedule: [5],
}

test(`each miss shows when it split from the answer`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 4, 2], `default`)

  expect(view.misses).toMatchObject([
    {
      ott: 6,
      name: `Crocodiles`,
      splitAge: 250,
      isInsideAnswer: false,
      counts: true,
    },
    {
      ott: 4,
      name: `Parrots`,
      splitAge: 64,
      isInsideAnswer: false,
      counts: true,
    },
    {
      ott: 2,
      name: `Eagles`,
      splitAge: 62,
      isInsideAnswer: false,
      counts: true,
    },
  ])
  expect(view.status).toBe(`playing`)
})

test(`a guess that contains the answer splits at its own age`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [5], `default`)

  expect(view.misses).toMatchObject([
    {
      ott: 5,
      name: `Land birds`,
      splitAge: 64,
      isInsideAnswer: false,
      counts: true,
    },
  ])
})

test(`guessing the answer reveals it and ends the guesses`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [2, 1, 6], `default`)

  expect(view).toMatchObject({
    status: `solved`,
    misses: [{ name: `Eagles` }],
    mode: `default`,
    answer: {
      ott: 1,
      name: `Owls`,
      photo: { file: `Owl.jpg`, member: null },
      article: `Owl`,
      taxonName: `Strigiformes`,
      rank: `order`,
    },
  })
})

test(`a puzzle with no guess placed is new`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [999], `default`)

  expect(view).toMatchObject({ status: `new`, misses: [] })
})

test(`repeated and unknown guesses are skipped`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 6, 999], `hard`)

  expect(view.misses.map(({ ott }) => ott)).toStrictEqual([6])
})

test.each([
  { mode: `default`, counts: [true, true, false] },
  { mode: `hard`, counts: [true, true, true] },
] as const)(
  `in $mode mode, every guess is placed, and whether each counts is $counts`,
  ({ mode, counts }) => {
    const { viewPuzzle } = createGame(DATA)

    const view = viewPuzzle(FIRST_PUZZLE, [6, 2, 4], mode)

    expect(view.misses.map(miss => [miss.name, miss.counts])).toStrictEqual(
      [`Crocodiles`, `Eagles`, `Parrots`].map((name, index) => [
        name,
        counts[index],
      ]),
    )
  },
)

test(`in default mode, a guess at the closest miss's split age doesn't count`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4, 5], `default`)

  expect(view.misses.map(miss => [miss.name, miss.counts])).toStrictEqual([
    [`Parrots`, true],
    [`Land birds`, false],
  ])
})

test(`an uncounted guess joins the chronogram`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [2, 6], `default`)

  expect(view.chronogram.filter(node => node.kind === `miss`)).toHaveLength(2)
})

test(`a guess inside the answer is marked inside and splits at the answer's own age`, () => {
  const { viewPuzzle } = createGame(LAND_BIRDS_DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 1], `default`)

  expect(view.misses).toMatchObject([
    { name: `Crocodiles`, splitAge: 250, isInsideAnswer: false },
    { name: `Owls`, splitAge: 64, isInsideAnswer: true },
  ])
})

test(`in default mode, every guess inside the answer counts`, () => {
  const { viewPuzzle } = createGame(LAND_BIRDS_DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [1, 2, 4], `default`)

  expect(view.misses.map(({ name }) => name)).toStrictEqual([
    `Owls`,
    `Eagles`,
    `Parrots`,
  ])
})

test.each([
  {
    case: `a sister group`,
    guesses: [4],
    clue: {
      kind: `shared`,
      clade: { text: `land birds`, form: `plural` },
    },
  },
  {
    case: `a sister group whose shared ancestor is unnamed`,
    guesses: [2],
    clue: {
      kind: `shared`,
      clade: { text: `land birds`, form: `plural` },
    },
  },
  {
    case: `a group holding the answer`,
    guesses: [5],
    clue: {
      kind: `one-of`,
      clade: { text: `land birds`, form: `plural` },
    },
  },
  {
    case: `a guess sharing only the root`,
    guesses: [6],
    clue: { kind: `none` },
  },
])(`in default mode, $case gets its clue`, ({ guesses, clue }) => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

  expect(view).toMatchObject({ clue })
})

test.each([
  {
    case: `a sister group of the answer`,
    guesses: [2, 4],
    uncountedGuess: {
      kind: `shared`,
      name: { title: `Parrots` },
      clade: { text: `land birds`, form: `plural` },
    },
  },
  {
    case: `a group holding the answer`,
    guesses: [2, 5],
    uncountedGuess: {
      kind: `one-of`,
      name: { title: `Land birds` },
      clade: { text: `land birds`, form: `plural` },
    },
  },
  {
    case: `a guess sharing only the root`,
    guesses: [4, 6],
    uncountedGuess: { kind: `none`, name: { title: `Crocodiles` } },
  },
])(
  `an uncounted guess of $case gets its clue`,
  ({ guesses, uncountedGuess }) => {
    const { viewPuzzle } = createGame(DATA)

    const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

    expect(view).toMatchObject({ uncountedGuess })
  },
)

test.each([
  {
    case: `a group sharing a named group with the answer rules itself out`,
    species: [],
    rulesOut: { text: `parrots`, form: `plural` },
  },
  {
    case: `a species rules out nothing`,
    species: [4],
    rulesOut: null,
  },
])(`$case`, ({ species, rulesOut }) => {
  const { viewPuzzle } = createGame({ ...DATA, species })

  const view = viewPuzzle(FIRST_PUZZLE, [2, 4], `default`)

  expect(view).toMatchObject({
    uncountedGuess: { name: { title: `Parrots` }, rulesOut },
  })
})

test(`only the last guess is reported when it's uncounted`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4, 6, 2], `default`)

  expect(view).toMatchObject({ status: `playing`, uncountedGuess: null })
})

test(`in hard mode, only a guess inside the answer gets a clue`, () => {
  const { viewPuzzle } = createGame(LAND_BIRDS_DATA)
  const { viewPuzzle: viewOwls } = createGame(DATA)

  const inside = viewPuzzle(FIRST_PUZZLE, [1], `hard`)
  const sister = viewOwls(FIRST_PUZZLE, [4], `hard`)

  expect(inside).toMatchObject({
    clue: { kind: `includes`, clade: { text: `owls`, form: `plural` } },
  })
  expect(sister).toMatchObject({ clue: { kind: `none` } })
})

test(`a name that starts with a proper noun keeps its capital`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    capitalizedNames: [5],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: {
      kind: `shared`,
      clade: { text: `Land birds`, form: `plural` },
    },
  })
})

test(`a clue marks a group named with a singular noun as collective`, () => {
  const { viewPuzzle } = createGame({ ...DATA, collectiveNames: [5] })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: { kind: `shared`, clade: { text: `land birds`, form: `collective` } },
  })
})

test(`a counted guess rules out the largest named group holding it that the answer is outside`, () => {
  const { viewPuzzle } = createGame(DATA)

  const shared = viewPuzzle(FIRST_PUZZLE, [4], `default`)
  const none = viewPuzzle(FIRST_PUZZLE, [6], `default`)

  expect(shared).toMatchObject({
    clue: { kind: `shared`, rulesOut: { text: `parrots` } },
  })
  expect(none).toMatchObject({
    clue: { kind: `none`, rulesOut: { text: `crocodiles` } },
  })
})

test(`a clue's group says which clade it is`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: {
      kind: `shared`,
      clade: { text: `land birds`, ott: 5, title: `Land birds` },
    },
  })
})

test.each([
  { guesses: [6], facts: [`They hunt at night.`] },
  { guesses: [6, 4], facts: [`They hunt at night.`] },
  {
    guesses: [6, 4, 2],
    facts: [`They hunt at night.`, `They can turn their heads far around.`],
  },
  // Crocodiles are no closer than parrots, so that guess is free
  { guesses: [4, 6, 2], facts: [`They hunt at night.`] },
])(
  `after $guesses, the answer facts are those its counted guesses reveal`,
  ({ guesses, facts }) => {
    const { viewPuzzle } = createGame(DATA)

    const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

    expect(view).toMatchObject({ status: `playing`, answerFacts: facts })
  },
)

test(`in hard mode, guesses reveal no answer facts`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 4], `hard`)

  expect(view).toMatchObject({ status: `playing`, answerFacts: [] })
})

test(`each Puzzle's answer is its entry in the schedule`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    answers: [1, 2, 4].map(ott => ({ ...DATA.answers[0]!, ott })),
    schedule: [2, 4, 1],
  })
  const answerOf = (puzzle: number) => {
    const view = viewPuzzle(toPuzzleNumber(puzzle)!, [1, 2, 4], `hard`)
    return view.status === `solved` ? view.answer.name : null
  }

  const answers = [1, 2, 3].map(answerOf)

  expect(answers).toStrictEqual([`Eagles`, `Parrots`, `Owls`])
})

test(`a Puzzle past the end of the schedule throws`, () => {
  const { viewPuzzle } = createGame(DATA)

  expect(() => viewPuzzle(toPuzzleNumber(2)!, [], `default`)).toThrow(
    `Puzzle 2`,
  )
})

test.each([
  {
    case: `an Answer the tree lacks`,
    answers: [99],
    schedule: [99],
    error: `lacks the Answer`,
  },
  {
    case: `a scheduled Answer with no entry`,
    answers: [1],
    schedule: [2],
    error: `has no entry`,
  },
  { case: `an empty schedule`, answers: [1], schedule: [], error: `is empty` },
])(`game data with $case fails to load`, ({ answers, schedule, error }) => {
  const data = {
    ...DATA,
    answers: answers.map(ott => ({ ...DATA.answers[0]!, ott })),
    schedule,
  }

  expect(() => createGame(data)).toThrow(error)
})

test(`players can type a clade's name or any of its aliases`, () => {
  const { guessNames } = createGame(DATA)

  expect(guessNames).toContainEqual([`Strigiformes`, 1])
  expect(guessNames).toContainEqual([`Owls`, 1])
})

test.each([
  {
    scenario: `a shared group leave out what's ruled out`,
    data: KESTRELS_DATA,
    guesses: [4],
    ideas: [`Eagles`, `Kestrels`, `Owls`],
  },
  {
    scenario: `a guess holding the answer may include the answer`,
    data: DATA,
    guesses: [5],
    ideas: [`Eagles`, `Parrots`, `Owls`],
  },
  {
    scenario: `the closest guess leave out what an uncounted guess rules out`,
    data: {
      ...DATA,
      tree: parseGameTree(
        `(((Owls_ott1:62,Eagles_ott2:62,Kestrels_ott8:62,Hornbills_ott9:62)mrcaott1ott2:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
      ),
      fame: [2, 4, 1, 6, 5, 7, 8, 9],
    },
    guesses: [2, 4],
    ideas: [`Hornbills`, `Kestrels`, `Owls`],
  },
])(`the guess ideas of $scenario`, ({ data, guesses, ideas }) => {
  const { viewPuzzle } = createGame(data)

  const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

  expect(view).toMatchObject({ guessIdeas: { from: `members` } })
  expect(listIdeaNames(view)).toStrictEqual(new Set(ideas))
})

test(`a guess that shares no named group gets ideas from the whole tree, without what it rules out`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    tree: parseGameTree(
      `((Owls_ott1:64,Parrots_ott4:64)Land_birds_ott5:186,(Alligators_ott6:90,Caimans_ott9:90)Crocodilians_ott8:160)Archosaurs_ott7;`,
    ),
    fame: [1, 4, 5, 6, 8, 9, 7],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [6], `default`)

  expect(view).toMatchObject({
    clue: { kind: `none` },
    guessIdeas: { from: `members` },
  })
  expect(listIdeaNames(view)).toStrictEqual(
    new Set([`Land birds`, `Parrots`, `Owls`]),
  )
})

test(`a guess idea says whether its name is scientific`, () => {
  const { viewPuzzle } = createGame({
    ...KESTRELS_DATA,
    scientificNames: [2],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    guessIdeas: {
      clades: expect.arrayContaining([
        { ott: 2, name: `Eagles`, isScientific: true, shortText: `` },
      ]) as unknown,
    },
  })
})

test(`guess ideas are the same for every answer the clues allow`, () => {
  const ideasFor = (answer: number) =>
    listIdeaNames(
      createGame({
        ...KESTRELS_DATA,
        answers: [{ ...DATA.answers[0]!, ott: answer }],
        schedule: [answer],
      }).viewPuzzle(FIRST_PUZZLE, [4], `default`),
    )

  expect(ideasFor(2)).toStrictEqual(ideasFor(1))
})

test.each([
  { scenario: `two members of a shared group`, data: DATA, guesses: [4] },
  { scenario: `one bigger group`, data: LAND_BIRDS_DATA, guesses: [1] },
])(`$scenario left gives no guess ideas`, ({ data, guesses }) => {
  const { viewPuzzle } = createGame(data)

  const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

  expect(view).toMatchObject({ status: `playing`, guessIdeas: null })
})

test(`two bigger groups left are guess ideas`, () => {
  const { viewPuzzle } = createGame({
    ...LAND_BIRDS_DATA,
    tree: parseGameTree(
      `(((Owls_ott1:62,Eagles_ott2:62)Raptors_ott8:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
    ),
    fame: [2, 4, 1, 6, 8, 5, 7],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [1], `default`)

  expect(listIdeaNames(view)).toStrictEqual(new Set([`Raptors`, `Land birds`]))
})

test(`there are no guess ideas in hard mode`, () => {
  const { viewPuzzle } = createGame(KESTRELS_DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4], `hard`)

  expect(view).toMatchObject({ guessIdeas: null })
})

test.each([
  {
    scenario: `a guess inside the answer gets the best-known groups holding it`,
    guesses: [1],
    ideas: [`Raptors`, `Land birds`, `Reptiles`],
  },
  {
    scenario: `a group holding a guess outside the answer isn't an idea`,
    guesses: [6, 1],
    ideas: [`Raptors`, `Land birds`, `Birds`],
  },
])(`$scenario`, ({ guesses, ideas }) => {
  const { viewPuzzle } = createGame({
    ...LAND_BIRDS_DATA,
    tree: parseGameTree(
      `(((((Owls_ott1:62,Eagles_ott2:62)Raptors_ott8:2,Parrots_ott4:64)Land_birds_ott5:6,Ducks_ott9:70)Birds_ott10:180,Crocodiles_ott6:250)Reptiles_ott11:100,Sharks_ott7:350)Vertebrates_ott12;`,
    ),
    fame: [11, 8, 5, 10, 1, 2, 4, 9, 6, 7, 12],
  })

  const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

  expect(view).toMatchObject({ guessIdeas: { from: `bigger` } })
  expect(listIdeaNames(view)).toStrictEqual(new Set(ideas))
})

test.each([
  { scenario: `the disputed group itself`, guess: 4, rulesOut: null },
  {
    scenario: `a member of the disputed group`,
    guess: 3,
    rulesOut: { text: `keas` },
  },
])(
  `a guess of $scenario rules out neither it nor the group above`,
  ({ guess, rulesOut }) => {
    const { viewPuzzle } = createGame({
      ...DATA,
      tree: parseGameTree(
        `((Owls_ott1:64,((Keas_ott3:10,Lories_ott8:10)Parrots_ott4:40,Songbirds_ott9:50)Parrots_and_songbirds_ott10:14)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
      ),
      fame: [1, 3, 8, 4, 9, 10, 5, 6, 7],
      answers: [{ ...DATA.answers[0]!, disputedGroups: [4] }],
    })

    const view = viewPuzzle(FIRST_PUZZLE, [guess], `default`)

    expect(view).toMatchObject({ clue: { kind: `shared`, rulesOut } })
  },
)

test(`a ruled-out group can be larger than the guess`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    tree: parseGameTree(
      `(((Owls_ott1:62,Eagles_ott2:62)mrcaott1ott2:2,(Parrots_ott4:30,Keas_ott3:30)True_parrots_ott8:34)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
    ),
    fame: [2, 4, 3, 1, 6, 8, 5, 7],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [3], `default`)

  expect(view).toMatchObject({ clue: { rulesOut: { text: `true parrots` } } })
})

test(`a clue's group says what one member is`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({ clue: { clade: { member: `a land bird` } } })
})

/** The names of a Puzzle's Guess ideas */
const listIdeaNames = (view: PuzzleView): Set<string> =>
  new Set(
    view.status === `playing`
      ? view.guessIdeas?.clades.map(({ name }) => name)
      : [],
  )

test(`a clade's explanation has its photos and article`, () => {
  const { explain } = createGame(DATA)

  expect(explain(4)).toMatchObject({
    sentence: `Bright birds that can mimic speech.`,
    article: `Parrot`,
    photos: [{ name: `Parrots`, file: `Parrot.jpg` }],
  })
})

test(`a clade without an explanation still has an article and no photos`, () => {
  const { explain } = createGame({ ...DATA, explanations: [] })

  expect(explain(4)).toStrictEqual({
    sentence: ``,
    article: `Parrot`,
    photos: [],
  })
})

test.each([0, 999])(`nothing explains OTT %i, outside the pool`, ott => {
  const { explain } = createGame(DATA)

  expect(explain(ott)).toBeNull()
})

test(`the guess names list the best-known clades first, and aliases last`, () => {
  const { guessNames } = createGame(DATA)

  expect(guessNames.map(([name]) => name)).toStrictEqual([
    `Eagles`,
    `Parrots`,
    `Owls`,
    `Crocodiles`,
    `Land birds`,
    `Archosaurs`,
    `owl`,
    `Strigiformes`,
  ])
})
