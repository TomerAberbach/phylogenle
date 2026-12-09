# Glossary

Identifiers, tests, docs, and commit descriptions use these terms exactly. UI
copy may use everyday phrasing where players expect it, such as "today's clade"
for the **Answer**. "Game" alone means the whole app and its data.

## Game

| Term                | Definition                                                                                                                                                                                                                                                                         | Aliases to avoid                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Clade**           | A node of the tree of life together with all of its descendants                                                                                                                                                                                                                    | Group (for a Clade), node (outside tree code) |
| **Puzzle**          | One day's challenge, numbered from the first day, with one **Answer**                                                                                                                                                                                                              | Game, round, daily                            |
| **Answer**          | The **Clade** a **Puzzle** asks for                                                                                                                                                                                                                                                | Secret, target, mystery clade, solution       |
| **Guess**           | A **Clade** a player submits for a **Puzzle**                                                                                                                                                                                                                                      | Attempt, try                                  |
| **Miss**            | A **Guess** that isn't the **Answer**                                                                                                                                                                                                                                              | Wrong guess                                   |
| **Clue**            | What the game says about the closest **Miss** or an **Uncounted guess**: that the **Answer** includes it, or, outside **Hard mode**, is one of it or shares a named group with it and is outside the largest named group holding it, below any the taxonomy puts the **Answer** in | Hint, tip                                     |
| **Answer fact**     | A sentence about the **Answer**, one of five from vague to telling, revealed outside **Hard mode** after the 1st, 3rd, 5th, 8th, and 11th counted **Miss**. "Hint" in the UI                                                                                                       | Hint, fact, trivia                            |
| **Guess ideas**     | Well-known **Clades** of the group a **Clue** names, or of the whole tree when it names none, outside every **Clade** a **Clue** has ruled out, or bigger groups than a **Guess** the **Answer** includes, for the player to guess                                                 | Browse list, suggestions                      |
| **Solve**           | To guess the **Answer**                                                                                                                                                                                                                                                            | Win, finish                                   |
| **Uncounted guess** | A **Miss** outside **Hard mode** that isn't closer than every earlier counted **Miss** nor inside the **Answer**, which joins the **Chronogram** and gets a **Clue** but doesn't count. "Free" in the UI                                                                           | Refused guess, free guess, skip               |
| **Hard mode**       | The mode under which every **Guess** counts. A player turns it on before a **Puzzle**'s first **Guess**, which locks the **Puzzle**'s mode                                                                                                                                         | Expert mode, free guessing                    |
| **Split age**       | The age, in **Mya**, of the most recent common ancestor of a **Guess** and the **Answer**                                                                                                                                                                                          | Score, distance, MRCA age, divergence time    |
| **Closeness**       | One of five levels of **Split age**, from 0 (distant) to 4 (close), which colors a **Miss**                                                                                                                                                                                        | Heat, temperature                             |
| **Mya**             | Millions of years ago                                                                                                                                                                                                                                                              | Ma, MYA, million years                        |
| **Saved puzzle**    | A player's **Guesses** on a **Puzzle** and whether they solved it on its own day, kept in their browser                                                                                                                                                                            | Saved game, progress                          |
| **Streak**          | A run of consecutive daily **Puzzles** solved on their own day                                                                                                                                                                                                                     | Run, chain                                    |
| **Archive**         | Past **Puzzles**, which a player can play without changing their **Stats**                                                                                                                                                                                                         | History, practice mode                        |
| **Stats**           | The counts of daily **Puzzles** solved on their own day: the number solved, **Streaks**, and the average guess count                                                                                                                                                               | Statistics (in code)                          |
| **Solved late**     | Solved from the **Archive** after its day, which leaves **Stats** unchanged                                                                                                                                                                                                        | Late solve                                    |
| **Share text**      | The summary a player copies after solving: the **Puzzle** number, the guess count, **Hard mode** if on, and each closer **Split age**                                                                                                                                              | Results, emoji grid                           |
| **Display name**    | The name players see for a **Clade**                                                                                                                                                                                                                                               | Label, title                                  |
| **Guess name**      | A name a player can type for a **Clade**: its **Display name** or an **Alias**                                                                                                                                                                                                     | Option, suggestion                            |
| **Alias**           | A name players may type for a **Clade** other than its **Display name**                                                                                                                                                                                                            | Synonym (outside the taxonomy)                |
| **Explanation**     | What a **Clade** is, in everyday words and the same on every **Puzzle**: a sentence, a short text for chips, and **Photos**                                                                                                                                                        | Description, blurb, gloss                     |
| **Photo**           | A Wikimedia Commons file that shows a **Clade** or one of its members, from its Wikidata item                                                                                                                                                                                      | Image, picture                                |

## Chronogram

| Term                | Definition                                                                                                                    | Aliases to avoid              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| **Chronogram**      | The tree of a **Puzzle**'s **Misses** and its **Answer**, with branches drawn to time                                         | Tree view, phylogeny, diagram |
| **Split**           | A node where lineages diverge, in the **Dated tree**, the **Game tree**, or a **Chronogram**                                  | Fork, branch point            |
| **Tip**             | A node with no children: a living taxon in the **Dated tree**, or a **Miss** or the **Answer** in a **Chronogram**            | Leaf                          |
| **Geological zoom** | The time axis whose **Columns** widen with the number of **Splits** they hold, so close splits stay apart. "Zoomed" for short | Adaptive axis, smart scale    |
| **True scale**      | The time axis on which time runs evenly from the oldest **Split** to now                                                      | Linear view, real scale       |
| **Time scale**      | The time axis of the **Chronogram**: **Geological zoom** or **True scale**                                                    | View, mode                    |
| **Interval**        | A named span of geological time: an era, period, or epoch                                                                     | Band                          |
| **Era**             | A top-level **Interval**, drawn as one or more **Columns**                                                                    |                               |
| **Column**          | An **Interval** drawn as a vertical strip of the **Chronogram**'s time axis                                                   | Band, lane                    |

## Data

| Term                    | Definition                                                                                                                                                                                                                                | Aliases to avoid                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **Dated tree**          | The full tree of life with an age on every node, with the **Tree patches** applied                                                                                                                                                        | Full tree, source tree              |
| **Tree patch**          | A change to the **Dated tree** for a taxon it lacks or labels as another, with its reason and, for an age, its source                                                                                                                     | Graft, tree fix                     |
| **Game tree**           | The **Dated tree** pruned to the **Guess pool** and the **Splits** between its **Clades**, which every **Split age** is computed on                                                                                                       | Pruned tree                         |
| **Taxon**               | An entry in the Open Tree Taxonomy or Wikidata, which may not be a **Clade**. Only in the data pipeline                                                                                                                                   | Clade (for a taxonomy entry)        |
| **Broken taxon**        | A **Taxon** the Open Tree synthesis found non-monophyletic, placed at the node that best matches its members                                                                                                                              | Non-monophyletic group              |
| **Placement**           | The node of the **Dated tree** a **Broken taxon** is put at                                                                                                                                                                               | Match                               |
| **Lost clade**          | A clade of the Open Tree synthesis whose label the **Dated tree** lost, named again at the common ancestor of its tips                                                                                                                    | Missing clade                       |
| **Intruder**            | A species the **Dated tree** places inside a **Taxon**'s node though it's outside the **Taxon**                                                                                                                                           | Contaminant, outlier                |
| **Member**              | An organism or **Clade** inside a group: a species Claude lists for a **Well-known group**, a **Tip** inside a **Broken taxon**, or the **Clade** a **Photo** shows in place of its **Answer** or the **Clade** its **Explanation** is of |                                     |
| **Sitelinks**           | How many Wikimedia sites have a page on a **Taxon**, the pipeline's measure of how well known it is                                                                                                                                       | Popularity, fame                    |
| **Link**                | A pairing of a Wikidata item with a node's OTT, found through another taxonomy's ID, a node's only **Taxon**, or a common name                                                                                                            | Mapping                             |
| **Candidate**           | A node of the **Dated tree** with its English common names, waiting for a **Verdict**                                                                                                                                                     | Suggestion, match                   |
| **Review**              | To ask a model for a **Verdict** on each **Candidate**                                                                                                                                                                                    | Classify, label                     |
| **Verdict**             | The judgment on a **Candidate**: whether a name covers exactly that **Clade**, and whether it can be an **Answer**                                                                                                                        | Label, decision                     |
| **Suggested name**      | A common name Claude suggested for a node of the **Dated tree** that a **Well-known group** lacks, which the node's **Verdict** then judges                                                                                               | Proposed name, gap name             |
| **Well-known group**    | A group Claude expects players to guess, with its scientific names and example members                                                                                                                                                    | Famous group                        |
| **Gap**                 | A **Well-known group** that no **Guess name** matches and the pipeline couldn't place on the **Dated tree**                                                                                                                               | Missing group                       |
| **Audit**               | To ask a model to check the names of accepted **Verdicts** and correct them                                                                                                                                                               | Recheck, second review              |
| **Verdict override**    | A **Verdict** decided by hand in `data/verdict-overrides.json`, which replaces the stored **Verdict** whenever a step reads the **Verdicts**                                                                                              | Manual verdict, hand edit           |
| **Reviewed taxon name** | A scientific name, rank, and article checked by hand for a **Taxon** whose Wikidata name differs from the **Dated tree**'s                                                                                                                | Corrected name                      |
| **Name grammar**        | How an English **Display name** reads mid-sentence: whether it keeps its capital, whether it's plural, collective, such as "Beech family", singular, or a mass noun, and what one member of a plural or mass noun is, such as "an owl"    | Casing                              |
| **Guess pool**          | The **Clades** a player may guess: every **Candidate** whose **Verdict** accepts it                                                                                                                                                       | Vocabulary, dictionary              |
| **Trial**               | Claude arguing for and against a **Clade** as an **Answer** and voting on it, which bars the **Clade** from the **Answer pool** when most votes are against or find that a plainer name would feel right                                  | Audit (for Answers), fairness check |
| **Answer pool**         | The **Clades** a **Puzzle** may use as its **Answer**, a subset of the **Guess pool**                                                                                                                                                     | Answer list, solutions              |
| **Answer schedule**     | Each **Puzzle**'s **Answer**, in **Puzzle** order, written years ahead in a random order                                                                                                                                                  |                                     |

## Relationships

- A **Puzzle** has exactly one **Answer**, and a player makes zero or more
  **Guesses** on it
- A **Guess** is either the **Answer** or a **Miss**, and each **Miss** has
  exactly one **Split age**
- A **Puzzle** is played in **Hard mode** or not, and only outside it can a
  **Miss** be an **Uncounted guess**
- A **Chronogram** has one **Tip** for each **Miss** and one for the **Answer**
- The **Answer schedule** lists exactly one **Answer** for each **Puzzle**, from
  the **Answer pool**
- The **Answer pool** is part of the **Guess pool**, which is part of the
  **Candidates**
- A **Candidate** has at most one **Verdict**, and a **Clade** has exactly one
  **Display name** and zero or more **Aliases**
- A **Verdict** has at most one **Verdict override**, and an English **Display
  name** has exactly one **Name grammar**
- The **Game tree** is the **Dated tree** pruned to the **Guess pool**
- A **Broken taxon** has at most one **Placement**, and a node at most one
- A Wikidata item has at most one **Link**, and a node has zero or more
- A **Well-known group** has one or more **Members**, and becomes a **Gap** when
  the pipeline can't place it
- A **Saved puzzle** belongs to exactly one **Puzzle**
- An **Answer** has exactly five **Answer facts**
- A **Clade** of the **Guess pool** has at most one **Explanation**, which never
  depends on an **Answer**
- Outside **Hard mode**, a **Clue** comes with three **Guess ideas**, which may
  include the **Answer**. With fewer left it comes with none, except that two
  bigger groups are enough
