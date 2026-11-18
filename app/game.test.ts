import { expect, test } from 'vitest'
import { parseGameTree } from '../test/game-tree.ts'
import { createGame } from './game.ts'
import type { GameData } from './game.ts'

// One Answer, so every Puzzle's Answer is owls
const DATA: GameData = {
  tree: parseGameTree(
    `(((Owls_ott1:62,Eagles_ott2:62)mrcaott1ott2:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
  ),
  aliases: [[1, [`owl`, `Strigiformes`]]],
  answers: [{ ott: 1, photo: { file: `Owl.jpg`, member: null } }],
  passSeed: 1,
}

test(`each missed guess shows when it split from the answer`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [6, 4, 2])

  expect(view.misses).toStrictEqual([
    { ott: 6, name: `Crocodiles`, splitAge: 250 },
    { ott: 4, name: `Parrots`, splitAge: 64 },
    { ott: 2, name: `Eagles`, splitAge: 62 },
  ])
  expect(view.status).toBe(`playing`)
})

test(`a guess that contains the answer splits at its own age`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [5])

  expect(view.misses).toStrictEqual([
    { ott: 5, name: `Land birds`, splitAge: 64 },
  ])
})

test(`guessing the answer reveals it and ends the guesses`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [2, 1, 6])

  expect(view).toMatchObject({
    status: `solved`,
    misses: [{ name: `Eagles` }],
    answer: {
      ott: 1,
      name: `Owls`,
      photo: { file: `Owl.jpg`, member: null },
    },
  })
})

test(`repeated and unknown guesses are skipped`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [6, 6, 999])

  expect(view.misses.map(({ ott }) => ott)).toStrictEqual([6])
})

test(`each Puzzle's answer comes from the pool in order`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    answers: [
      { ott: 2, photo: null },
      { ott: 4, photo: null },
      { ott: 1, photo: null },
    ],
  })
  const answerOf = (puzzle: number) => {
    const view = viewPuzzle(puzzle, [1, 2, 4])
    return view.status === `solved` ? view.answer.name : null
  }

  expect([1, 2, 3].map(answerOf)).toStrictEqual([`Eagles`, `Parrots`, `Owls`])
})

test(`each later pass through the pool comes in its own order`, () => {
  const answers = Array.from({ length: 6 }, (_, index) => ({
    ott: [1, 2, 4, 5, 6, 7][index]!,
    photo: null,
  }))
  const { viewPuzzle } = createGame({ ...DATA, answers })
  const allOtts = answers.map(({ ott }) => ott)
  const answerOf = (puzzle: number) => {
    const view = viewPuzzle(puzzle, allOtts)
    return view.status === `solved` ? view.answer.ott : null
  }

  const passes = [1, 2, 3].map(pass =>
    Array.from({ length: 6 }, (_, index) =>
      answerOf((pass - 1) * 6 + index + 1),
    ),
  )

  expect(passes.map(pass => new Set(pass).size)).toStrictEqual([6, 6, 6])
  expect(passes[1]).not.toStrictEqual(passes[0])
  expect(passes[2]).not.toStrictEqual(passes[1])
})

test(`players can type a clade's name or any of its aliases`, () => {
  const { guessNames } = createGame(DATA)

  expect(guessNames).toContainEqual([`Strigiformes`, 1])
  expect(guessNames).toContainEqual([`Owls`, 1])
})
