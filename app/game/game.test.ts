import { expect, test } from 'vitest'
import { parseGameTree } from '../../test/game-tree.ts'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import { createGame } from './game.ts'
import type { GameData } from './game.ts'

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
  articles: [],
  examples: [],
  answers: [
    {
      ott: 1,
      photo: { file: `Owl.jpg`, member: null },
      article: `Owl`,
      taxonName: `Strigiformes`,
      rank: `order`,
    },
  ],
  schedule: [1],
}

/** The same tree, with Land birds, which holds owls, eagles, and parrots, as the Answer */
const LAND_BIRDS_DATA: GameData = {
  ...DATA,
  answers: [{ ...DATA.answers[0]!, ott: 5 }],
  schedule: [5],
}

test(`each miss shows when it split from the answer`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 4, 2], `default`)

  expect(view.misses).toStrictEqual([
    { ott: 6, name: `Crocodiles`, splitAge: 250, isInsideAnswer: false },
    { ott: 4, name: `Parrots`, splitAge: 64, isInsideAnswer: false },
    { ott: 2, name: `Eagles`, splitAge: 62, isInsideAnswer: false },
  ])
  expect(view.status).toBe(`playing`)
})

test(`a guess that contains the answer splits at its own age`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [5], `default`)

  expect(view.misses).toStrictEqual([
    { ott: 5, name: `Land birds`, splitAge: 64, isInsideAnswer: false },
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
  { mode: `default`, misses: [`Crocodiles`, `Eagles`] },
  { mode: `hard`, misses: [`Crocodiles`, `Eagles`, `Parrots`] },
] as const)(`in $mode mode, the misses are $misses`, ({ mode, misses }) => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [6, 2, 4], mode)

  expect(view.misses.map(({ name }) => name)).toStrictEqual(misses)
})

test(`in default mode, a guess at the closest miss's split age doesn't count`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4, 5], `default`)

  expect(view.misses.map(({ name }) => name)).toStrictEqual([`Parrots`])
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
      clade: { text: `land birds`, isScientific: false },
    },
  },
  {
    case: `a sister group whose shared ancestor is unnamed`,
    guesses: [2],
    clue: {
      kind: `shared`,
      clade: { text: `land birds`, isScientific: false },
    },
  },
  {
    case: `a group holding the answer`,
    guesses: [5],
    clue: {
      kind: `one-of`,
      clade: { text: `land birds`, isScientific: false },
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
    refusal: {
      name: `Parrots`,
      clue: {
        kind: `shared`,
        clade: { text: `land birds`, isScientific: false },
      },
    },
  },
  {
    case: `a group holding the answer`,
    guesses: [2, 5],
    refusal: {
      name: `Land birds`,
      clue: {
        kind: `one-of`,
        clade: { text: `land birds`, isScientific: false },
      },
    },
  },
  {
    case: `a guess sharing only the root`,
    guesses: [4, 6],
    refusal: { name: `Crocodiles`, clue: { kind: `none` } },
  },
])(`a refused guess of $case gets its clue`, ({ guesses, refusal }) => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, guesses, `default`)

  expect(view).toMatchObject({ refusal })
})

test.each([
  {
    case: `a group sharing a named group with the answer rules itself out`,
    species: [],
    rulesOut: { text: `parrots`, isScientific: false },
  },
  {
    case: `a species rules out nothing`,
    species: [4],
    rulesOut: null,
  },
])(`$case`, ({ species, rulesOut }) => {
  const { viewPuzzle } = createGame({ ...DATA, species })

  const view = viewPuzzle(FIRST_PUZZLE, [2, 4], `default`)

  expect(view).toMatchObject({ refusal: { name: `Parrots`, rulesOut } })
})

test(`a refused group holding the answer rules out nothing`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [2, 5], `default`)

  expect(view).toMatchObject({ refusal: { rulesOut: null } })
})

test(`only the last guess's refusal is reported`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(FIRST_PUZZLE, [4, 6, 2], `default`)

  expect(view).toMatchObject({ status: `playing`, refusal: null })
})

test(`in hard mode, only a guess inside the answer gets a clue`, () => {
  const { viewPuzzle } = createGame(LAND_BIRDS_DATA)
  const { viewPuzzle: viewOwls } = createGame(DATA)

  const inside = viewPuzzle(FIRST_PUZZLE, [1], `hard`)
  const sister = viewOwls(FIRST_PUZZLE, [4], `hard`)

  expect(inside).toMatchObject({
    clue: { kind: `includes`, clade: { text: `owls`, isScientific: false } },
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
      clade: { text: `Land birds`, isScientific: false },
    },
  })
})

test(`a shared group's examples swap out the answer and the guess`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    examples: [
      [
        5,
        [
          [1, 2],
          [4, 2],
        ],
      ],
    ],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: {
      kind: `shared`,
      examples: [
        { text: `eagles`, isScientific: false },
        { text: `eagles`, isScientific: false },
      ],
    },
  })
})

test(`a branch with only relatives of the answer gives its example's place to another branch`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    examples: [[5, [[1], [2, 6]]]],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: {
      kind: `shared`,
      examples: [{ text: `eagles` }, { text: `crocodiles` }],
    },
  })
})

test(`a clue marks a group named with a singular noun as collective`, () => {
  const { viewPuzzle } = createGame({ ...DATA, collectiveNames: [5] })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: { kind: `shared`, clade: { text: `land birds`, isCollective: true } },
  })
})

test(`a clue's group names its Wikipedia article`, () => {
  const { viewPuzzle } = createGame({ ...DATA, articles: [[5, `Land_bird`]] })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: {
      kind: `shared`,
      clade: { text: `land birds`, article: `Land_bird` },
    },
  })
})

test(`a species' singular name among the examples starts with the`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    species: [2],
    examples: [[5, [[2]]]],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: { examples: [{ text: `the eagles`, isScientific: false }] },
  })
})

test(`a species' scientific name among the examples starts without the`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    species: [2],
    scientificNames: [2],
    examples: [[5, [[2]]]],
  })

  const view = viewPuzzle(FIRST_PUZZLE, [4], `default`)

  expect(view).toMatchObject({
    clue: { examples: [{ text: `Eagles`, isScientific: true }] },
  })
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
