import { expect, test } from 'vitest'
import { parseDatedTree } from '../scripts/dated-tree.ts'
import { createGame } from './game.ts'
import type { GameData } from './game.ts'

const parsed = parseDatedTree(
  `(((Owls_ott1:62,Eagles_ott2:62)mrcaott1ott2:2,Parrots_ott4:64)Land_birds_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
)

// One Answer, so every Puzzle's Answer is owls
const DATA: GameData = {
  tree: {
    parents: [...parsed.parents],
    ages: [...parsed.ages],
    otts: [...parsed.otts],
    names: parsed.names,
  },
  aliases: [[1, [`owl`, `Strigiformes`]]],
  answers: [{ ott: 1, image: `Owl.jpg` }],
}

test(`each guess shows when it split from the answer`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [6, 4, 2])

  expect(view.guesses).toStrictEqual([
    { ott: 6, name: `Crocodiles`, splitAge: 250 },
    { ott: 4, name: `Parrots`, splitAge: 64 },
    { ott: 2, name: `Eagles`, splitAge: 62 },
  ])
  expect(view.answer).toBeNull()
})

test(`a guess that contains the answer splits at its own age`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [5])

  expect(view.guesses).toStrictEqual([
    { ott: 5, name: `Land birds`, splitAge: 64 },
  ])
})

test(`guessing the answer reveals it and ends the guesses`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [2, 1, 6])

  expect(view.guesses.map(({ name }) => name)).toStrictEqual([`Eagles`, `Owls`])
  expect(view.answer).toStrictEqual({ name: `Owls`, image: `Owl.jpg` })
})

test(`repeated and unknown guesses are skipped`, () => {
  const { viewPuzzle } = createGame(DATA)

  const view = viewPuzzle(1, [6, 6, 999])

  expect(view.guesses.map(({ ott }) => ott)).toStrictEqual([6])
})

test(`each Puzzle's answer comes from the pool in a fixed order`, () => {
  const { viewPuzzle } = createGame({
    ...DATA,
    answers: [
      { ott: 1, image: `` },
      { ott: 2, image: `` },
      { ott: 4, image: `` },
    ],
  })
  const answerOf = (puzzle: number) =>
    viewPuzzle(puzzle, [1, 2, 4]).guesses.at(-1)?.name

  const firstRound = [1, 2, 3].map(answerOf)

  expect(new Set(firstRound)).toStrictEqual(
    new Set([`Owls`, `Eagles`, `Parrots`]),
  )
  expect([4, 5, 6].map(answerOf)).toStrictEqual(firstRound)
})

test(`players can type a clade's name or any of its aliases`, () => {
  const { listGuessNames } = createGame(DATA)

  expect(listGuessNames()).toContainEqual([`Strigiformes`, 1])
  expect(listGuessNames()).toContainEqual([`Owls`, 1])
})
