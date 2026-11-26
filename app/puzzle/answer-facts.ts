/**
 * How many Answer facts the player sees after a number of counted guesses.
 * They come further apart as the game goes on, so solving early means more
 */
export const countRevealedFacts = (countedGuesses: number): number =>
  GUESSES_BEFORE_FACTS.filter(guesses => guesses <= countedGuesses).length

/**
 * The counted guess that reveals the next Answer fact after a number of
 * counted guesses, or null once all are revealed
 */
export const findNextFactGuess = (countedGuesses: number): number | null =>
  GUESSES_BEFORE_FACTS.find(guesses => guesses > countedGuesses) ?? null

/** The counted guesses that reveal each Answer fact */
const GUESSES_BEFORE_FACTS = [1, 3, 5, 8, 11]

/** How many Answer facts each Answer has */
export const FACTS_PER_ANSWER = GUESSES_BEFORE_FACTS.length
