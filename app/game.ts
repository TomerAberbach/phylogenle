import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { computeDepths, findCommonAncestor } from './game-tree.ts'
import type { GameTree } from './game-tree.ts'
import { shuffle } from './shuffle.ts'

// What the pipeline writes to data/game/game.json
export type GameData = {
  tree: GameTree
  // Each named Clade's other names, which players may type
  aliases: [ott: number, aliases: string[]][]
  // In Puzzle order: Puzzle n's Answer is entry n - 1, wrapping around. The
  // pipeline only appends, so a Puzzle keeps its Answer as the pool grows
  answers: { ott: number; image: string }[]
}

type PlacedGuess = { ott: number; name: string; splitAge: number }

export type PuzzleView = {
  puzzle: number
  // The Guesses that aren't the Answer, in the order the player made them
  misses: PlacedGuess[]
  chronogram: Chronogram
} & (
  | { status: `playing` }
  | { status: `solved`; answer: { ott: number; name: string; image: string } }
)

// Once every Answer has had a Puzzle, each later pass through the pool comes
// in its own order, so a past Puzzle never gives away a future one
const PASS_SEED = 214_201_126

// A name a player can type, and the Clade it means
export type GuessName = [name: string, ott: number]

export type Game = {
  viewPuzzle: (puzzle: number, guessOtts: number[]) => PuzzleView
  // Every name players can type, sorted alphabetically
  guessNames: GuessName[]
}

export const createGame = (data: GameData): Game => {
  const { tree, answers } = data
  const depths = computeDepths(tree)
  const nodesByOtt = new Map<number, number>()
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      nodesByOtt.set(ott, node)
    }
  }

  // Places the Guesses that name a Clade in the pool, in order, skipping
  // repeats and anything after the Guess that solves the Puzzle
  const viewPuzzle = (puzzle: number, guessOtts: number[]): PuzzleView => {
    const index = puzzle - 1
    const pass = Math.floor(index / answers.length)
    const order = pass === 0 ? answers : shuffle(answers, PASS_SEED + pass)
    const answer = order[index % answers.length]!
    const answerNode = nodesByOtt.get(answer.ott)!
    const missNodes: number[] = []
    let isSolved = false
    for (const ott of new Set(guessOtts)) {
      const node = nodesByOtt.get(ott)
      if (node === answerNode) {
        isSolved = true
        break
      }
      if (node !== undefined) {
        missNodes.push(node)
      }
    }
    const view = {
      puzzle,
      misses: missNodes.map(node => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge:
          tree.ages[findCommonAncestor(tree, depths, node, answerNode)]!,
      })),
      chronogram: buildChronogram({ tree, missNodes, answerNode }),
    }
    return isSolved
      ? {
          ...view,
          status: `solved`,
          answer: { ...answer, name: tree.names[answerNode]! },
        }
      : { ...view, status: `playing` }
  }

  const guessNames: GuessName[] = []
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      guessNames.push([tree.names[node]!, ott])
    }
  }
  for (const [ott, aliases] of data.aliases) {
    guessNames.push(...aliases.map((alias): GuessName => [alias, ott]))
  }
  guessNames.sort(([first], [second]) => first.localeCompare(second))

  return { viewPuzzle, guessNames }
}
