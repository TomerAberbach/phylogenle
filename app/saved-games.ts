// A player's Guesses for one Puzzle, which the browser keeps
type SavedGame = { guesses: number[]; isSolved: boolean }

export type SavedGames = Record<number, SavedGame>

const STORAGE_KEY = `phylogenle:games`

// Reads the browser's saved games. A browser that blocks storage, or holds
// something unreadable, starts with none
export const loadSavedGames = (): SavedGames => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(stored) as SavedGames) : {}
  } catch {
    return {}
  }
}

export const storeSavedGames = (games: SavedGames): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games))
  } catch {
    // The game still works without storage, and forgets on reload
  }
}

export type Stats = {
  solved: number
  currentStreak: number
  longestStreak: number
  averageGuesses: number | null
}

// Counts solves of the daily Puzzles. A streak is a run of consecutive
// Puzzles solved, and the current one ends at today's Puzzle or, when today's
// isn't solved yet, yesterday's
export const computeStats = (games: SavedGames, today: number): Stats => {
  const solvedPuzzles = new Set(
    Object.entries(games)
      .filter(([, game]) => game.isSolved)
      .map(([puzzle]) => Number(puzzle)),
  )
  let longestStreak = 0
  let streak = 0
  for (let puzzle = 1; puzzle <= today; puzzle++) {
    streak = solvedPuzzles.has(puzzle) ? streak + 1 : 0
    longestStreak = Math.max(longestStreak, streak)
  }
  let currentStreak = 0
  for (
    let puzzle = solvedPuzzles.has(today) ? today : today - 1;
    solvedPuzzles.has(puzzle);
    puzzle--
  ) {
    currentStreak++
  }
  const guessCounts = [...solvedPuzzles].map(
    puzzle => games[puzzle]!.guesses.length,
  )
  return {
    solved: solvedPuzzles.size,
    currentStreak,
    longestStreak,
    averageGuesses:
      guessCounts.length === 0
        ? null
        : guessCounts.reduce((total, count) => total + count, 0) /
          guessCounts.length,
  }
}
