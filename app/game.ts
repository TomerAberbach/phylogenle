import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { computeDepths, findCommonAncestor } from './game-tree.ts'
import type { GameTree } from './game-tree.ts'

// What the pipeline writes to data/game/game.json
export type GameData = {
  tree: GameTree
  // Each named Clade's other names, which players may type
  aliases: [ott: number, aliases: string[]][]
  answers: { ott: number; image: string }[]
}

type PlacedGuess = { ott: number; name: string; splitAge: number }

export type PuzzleView = {
  puzzle: number
  guesses: PlacedGuess[]
  chronogram: Chronogram
  // Revealed once a Guess is the Answer
  answer: { name: string; image: string } | null
}

// A name a player can type, and the Clade it means
export type GuessName = [name: string, ott: number]

// Picks each Puzzle's Answer by shuffling the Answer pool once with a fixed
// seed, so the order is stable and doesn't follow the pool's order
const ANSWER_SEED = 214_201_126

export type Game = {
  viewPuzzle: (puzzle: number, guessOtts: number[]) => PuzzleView
  listGuessNames: () => GuessName[]
}

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = new Map<number, number>()
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      nodesByOtt.set(ott, node)
    }
  }
  const answers = shuffle(
    data.answers.toSorted((first, second) => first.ott - second.ott),
    ANSWER_SEED,
  )

  const answerFor = (puzzle: number) => answers[(puzzle - 1) % answers.length]!

  // Places the Guesses that name a Clade in the pool, in order, skipping
  // repeats and anything after the Guess that solves the Puzzle
  const viewPuzzle = (puzzle: number, guessOtts: number[]): PuzzleView => {
    const answer = answerFor(puzzle)
    const answerNode = nodesByOtt.get(answer.ott)!
    const guessNodes: number[] = []
    for (const ott of new Set(guessOtts)) {
      const node = nodesByOtt.get(ott)
      if (node !== undefined) {
        guessNodes.push(node)
        if (node === answerNode) {
          break
        }
      }
    }
    const isSolved = guessNodes.at(-1) === answerNode
    return {
      puzzle,
      guesses: guessNodes.map(node => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge:
          tree.ages[findCommonAncestor(tree, depths, node, answerNode)]!,
      })),
      chronogram: buildChronogram({ tree, depths, guessNodes, answerNode }),
      answer: isSolved
        ? { name: tree.names[answerNode]!, image: answer.image }
        : null,
    }
  }

  // Every name players can type, display names first, sorted alphabetically
  const listGuessNames = (): GuessName[] => {
    const names: GuessName[] = []
    for (const [node, ott] of tree.otts.entries()) {
      if (ott) {
        names.push([tree.names[node]!, ott])
      }
    }
    for (const [ott, aliases] of data.aliases) {
      names.push(...aliases.map((alias): GuessName => [alias, ott]))
    }
    return names.sort(([first], [second]) => first.localeCompare(second))
  }

  return { viewPuzzle, listGuessNames }
}

// Mulberry32, a small seeded generator of numbers from 0 to 1
const createRandom = (seed: number) => {
  let state = seed
  return () => {
    // Wraps to 32 bits
    state = (state + 0x6d_2b_79_f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

// A Fisher–Yates shuffle
const shuffle = <T>(values: T[], seed: number): T[] => {
  const random = createRandom(seed)
  const shuffled = [...values]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    const value = shuffled[index]!
    shuffled[index] = shuffled[other]!
    shuffled[other] = value
  }
  return shuffled
}
