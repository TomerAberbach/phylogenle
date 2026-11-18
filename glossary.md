# Glossary

Identifiers, tests, docs, and commit descriptions use these terms exactly. UI
copy may use everyday phrasing where players expect it, such as "today's clade"
for the **Answer**.

## Game

| Term           | Definition                                                                                                 | Aliases to avoid                           |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| **Clade**      | A node of the tree of life together with all of its descendants                                            | Taxon, group, node (outside tree code)     |
| **Puzzle**     | One day's game, numbered from the first day, with one **Answer**                                           | Game, round, challenge, daily              |
| **Answer**     | The **Clade** a **Puzzle** asks for                                                                        | Secret, target, mystery clade, solution    |
| **Guess**      | A **Clade** a player submits for a **Puzzle**                                                              | Attempt, try                               |
| **Split age**  | The age, in **Mya**, of the most recent common ancestor of a **Guess** and the **Answer**                  | Score, distance, MRCA age, divergence time |
| **Closeness**  | One of five bands of **Split age**, from 0 (distant) to 4 (close), which colors a **Guess**                | Heat, temperature                          |
| **Mya**        | Millions of years ago                                                                                      | Ma, MYA, million years                     |
| **Archive**    | Past **Puzzles**, which a player can play without changing their stats                                     | History, practice mode                     |
| **Share text** | The summary a player copies after solving: the **Puzzle** number, the guess count, and each best split age | Results, emoji grid                        |

## Chronogram

| Term                | Definition                                                                                                   | Aliases to avoid              |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| **Chronogram**      | The tree of a **Puzzle**'s **Guesses** and the hidden **Answer**, with branches drawn to time                | Tree view, phylogeny, diagram |
| **Geological zoom** | The time axis whose geological columns widen with the number of splits they hold, so close splits stay apart | Adaptive axis, smart scale    |
| **True scale**      | The time axis on which time runs evenly from the oldest split to now                                         | Linear view, real scale       |
| **Interval**        | A named span of geological time: an era, period, or epoch                                                    | Band, column (outside the UI) |

## Data

| Term            | Definition                                                                                                           | Aliases to avoid        |
| --------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **Dated tree**  | The full tree of life with an age on every node, which every **Split age** is computed on                            | Full tree, source tree  |
| **Candidate**   | A pairing of an English common name with a node of the **Dated tree**, waiting for a **Verdict**                     | Suggestion, match       |
| **Verdict**     | The judgment on a **Candidate**: whether the name covers exactly that **Clade**, and whether it can be an **Answer** | Review, label, decision |
| **Guess pool**  | The **Clades** a player may guess: every **Candidate** whose **Verdict** accepts it                                  | Vocabulary, dictionary  |
| **Answer pool** | The **Clades** a **Puzzle** may use as its **Answer**, a subset of the **Guess pool**                                | Answer list, solutions  |
