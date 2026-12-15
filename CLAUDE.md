# phylogenle

A daily guessing game on the tree of life. Each **Puzzle** has one hidden
**Clade**. Every **Miss** joins a chronogram at the age it split from the
answer, so the player closes in by guessing closer relatives.

## Project structure

```
phylogenle
├── server.ts   # Express entry point: middleware order, then Vite in development or the build in production
├── server/     # Express middleware: security headers, a site-wide rate limit, request logs. Has its own CLAUDE.md
├── app/        # The React Router app. Has its own CLAUDE.md
├── public/     # Icons, the link preview's image, and the files crawlers read
├── scripts/    # The data pipeline's steps, one runnable file each. Keep only runnable files here
├── pipeline/   # The modules the steps share, which turn the Dated tree and Wikidata names into the game's data. Has its own CLAUDE.md
├── data/       # Pipeline output. Only its files at the top level and game/game.json.enc are committed
├── test/       # Shared test helpers
└── e2e/        # Playwright tests against the production build, which serves e2e/fixtures/game.json. Its only Answer is owls
```

## Development

```sh
# Everything CI runs. Run before handing work back
pnpm check

pnpm dev        # Start the app on http://localhost:3000
pnpm start      # Serve the build

# Run one test file
pnpm test --run server/security.test.ts
pnpm test:e2e e2e/shell.test.ts  # Builds first
```

CI runs each script that `pnpm check` runs, `check:static`, `check:test`, and
`test:e2e`, as its own parallel job. Add a new check to one of them, or add its
script to both `check` and the matrix in `.github/workflows/ci.yml`. CI also
builds the Docker image and requests the home page from it, which `pnpm check`
skips. Run its commands from `ci.yml` after changing what `server.ts` or
`server/` imports, or what the `Dockerfile` copies.

`.node-version` pins Node 24 for CI and the Dockerfile's base image. Run the
checks on the same major version before trusting them, since Node's messages and
defaults change between majors.

After a dependency changes, hard-reload the dev app (Cmd+Shift+R). The browser
keeps Vite's old prebundled chunks, so the page loads two copies of React and
never hydrates.

`pnpm dev` runs Node with `--conditions=development`, so Node and Vite load the
same copy of `react-router`.

The server reads `PORT`, `APP_URL`, which defaults to `http://localhost:3000`,
`GAME_DATA_PATH`, which defaults to `data/game/game.json.enc`, and
`GAME_DATA_KEY`. `fly.toml` sets the deployed `APP_URL`, and a Fly secret sets
`GAME_DATA_KEY`. `pnpm dev`, `pnpm start`, and the `data:` steps but
`data:download` read `.env`, which is gitignored and holds `GAME_DATA_KEY`
locally, and `WIKIMEDIA_CONTACT`, the contact the steps send Wikimedia and no
other service.

The app deploys to Fly.io and is served at `phylogenle.com`. Every push to
`main` deploys once CI passes on it, through `.github/workflows/deploy.yml` and
the `FLY_API_TOKEN` secret of the `production` GitHub environment, which only
`main` can deploy to. Cloudflare hosts the domain's DNS, with its records set to
DNS only, because Fly issues the certificate and Cloudflare's proxy would block
its check.

The game's data is encrypted with AES-256-GCM, since it holds the Answer
schedule. Only a file whose name ends in `.enc` is encrypted, so the e2e fixture
stays plain JSON. Losing the key loses the schedule.

## Data pipeline

Run the steps in order. Each skips work it has done. The steps cache
intermediate output in `data/raw/` and `data/work/`, both gitignored. Review,
grammar, gaps, audit, trials, explanations, and game write the committed files
in `data/`.

```sh
pnpm data:download    # The Dated tree, the synthesis tree, its Broken taxa, and the taxonomy
pnpm data:wikidata    # Names and details of taxa, and links to items that lack an OTT, fetching only new ones
pnpm data:sitelinks   # How many Wikimedia sites cover each taxon
pnpm data:candidates  # Candidates, best known first
pnpm data:review      # Verdicts through `claude -p` on the subscription. Takes a count, and `--rejected` to review rejected Candidates again
pnpm data:articles    # Wikipedia articles, by name, and their sitelinks, for accepted Candidates whose items have none
pnpm data:grammar     # How each Display name reads mid-sentence: its capital, and whether it's plural, collective, singular, or a mass noun, and what one member is, such as "an owl", through `claude -p`
pnpm data:game        # The game's data from the accepted Verdicts
pnpm data:gaps        # Suggested names for Well-known groups the game lacks, and for groups near its well-known Clades
pnpm data:audit       # Corrections to accepted names. `--members` rejects groups placed by members whose node holds outsiders
pnpm data:facts       # Five Answer facts about each Answer, from its Wikipedia introduction, and Blind tests of the first two, through `claude -p`
pnpm data:trials      # Whether each possible Answer is fair, by Claude arguing both sides and judging, through `claude -p`
pnpm data:explanations # Explanations of the game data's Clades, through `claude -p`. Run `data:game` again after it
pnpm data:override-answer # Whether a Verdict override's Clade is an Answer
pnpm data:review-taxon-name # The Reviewed taxon names. Takes one to save, or an OTT and `remove`
pnpm data:answers     # The game data's Answers, relatives together, to read with `less`
```

After `data:gaps` suggests names, run `data:candidates`, `data:review`,
`data:articles`, `data:grammar`, `data:facts`, `data:trials`, `data:game`,
`data:explanations`, and `data:game` again. `data:game` stops when a scheduled
Answer has no Answer facts. After `data:audit`, run `data:articles`,
`data:grammar`, `data:facts`, `data:trials`, and `data:game` again, then
`data:explanations` and `data:game`. `data:facts` also rewrites facts that use a
name their Answer gained or start with a pronoun.

- The **Dated tree** is OneZoom's median fully dated tree (CC BY 4.0,
  https://doi.org/10.5281/zenodo.19049120), built from Open Tree synthesis 16.1.
  Credit it on the about page
- Explanations and Answer facts are based on Wikipedia introductions (CC BY-SA
  4.0). Credit Wikipedia on the about page
- Names come from Wikidata, which anyone can edit, and from Claude. Read the
  diffs of `data/verdicts.json`, `data/suggested-names.json`, and
  `data/name-grammar.json` before building the game, and read the Answers with
  `pnpm -s data:answers | less` before a deploy
- `pnpm data:game` lists the aliases it drops because another Clade has the same
  Display name or alias, and the Answers whose scientific name differs from the
  Dated tree's. Give each such Answer a Reviewed taxon name with
  `pnpm data:review-taxon-name <ott> <name> <rank> <reason> [article]`, even
  when the name and rank are Wikidata's, so a later Wikidata edit can't change
  them. Then run `data:candidates` and the steps after it, since Candidates take
  the reviewed names
- `data/reviewed-taxon-names.json.enc` is encrypted, since most Reviewed taxon
  names are of Answers. `pnpm -s data:review-taxon-name` prints them
- Of Clades whose Display names match or differ only as singular and plural,
  where one contains the other in the tree or the taxonomy, the game keeps only
  the best known. To keep both, give one another Display name, as Felidae has
  "Cat family"
- Decide a Verdict by hand only in `data/verdict-overrides.json`, with a reason.
  A review or an audit replaces a Verdict edited in `data/verdicts.json`.
  `readVerdicts` applies the overrides, so a step that writes Verdicts reads
  them with `readStoredVerdicts` instead, and no override gets stored
- `data:gaps` asks Claude for the groups near every Clade with at least 40
  sitelinks, as well as near each Answer, so the committed Suggested names don't
  point to the Answers. Keep it asking about more than the Answers
- `data/answer-facts.json.enc` is encrypted like the game's data, since its
  Answer facts would tell the Answer pool apart. `data:answers` prints them.
  Read a sample before a deploy, for facts that name the Answer or give it away
  in its first hint. A **Blind test** rewrites only the first two facts, and
  `data:facts` lists the Answers the first two still give away
- `data:explanations` reads the game's data, so run `data:game` before and after
  it when a Clade is added or renamed. It covers the whole Guess pool, so having
  an Explanation doesn't tell the Answer pool apart. `data:game` lists the
  Clades without one. Read the diff of `data/explanations.json`, and delete an
  entry to have it written again
- `data/verdicts.json` leaves out each accepted Verdict's `answer` and `reason`,
  which would tell the Answer pool apart. They're in
  `data/answer-judgments.json.enc`, encrypted like the game's data, and
  `data:answers` prints each Answer's reason
- `data/verdict-overrides.json` holds no marks as Answers, which would tell the
  Answer pool apart. An override keeps its review's mark. Change it with
  `pnpm data:override-answer <ott> yes|no|review`, then run `data:facts`,
  `data:trials`, and `data:game`
- `data:game` writes `data/photos.json`, each Clade's Photo. Anyone can change a
  Photo on Wikidata, so read its diff before a deploy. List a Photo not to show,
  such as a collage, in `data/ignored-photos.json`, with a reason, then run
  `data:candidates` and `data:game`
- A Clade that lost its **Trial** is never scheduled, though players can still
  guess it. `data/answer-trials.json.enc` is encrypted, since it would tell the
  Answer pool apart. `data:game` stops when a possible Answer hasn't been tried
  under its Display name, or lost under other aliases. It replaces an Answer of
  the next 30 days that lost its Trial, from the day after tomorrow on, and then
  prints the Puzzle to deploy before. A mark of yes from `data:override-answer`
  outranks a lost Trial. A Clade also loses when most judges find that a plainer
  name would feel right, as "iguana" does for "Green iguana"
- A Clade holding at least 300 others of the Guess pool is too broad to be an
  Answer, and is barred and replaced as one that lost its Trial is. The count is
  low where the game has few members, as with fungi, so bar such a Clade with
  `data:override-answer`
- A Verdict records the names it judged, and `data:review` reviews a Candidate
  again when its names change
- `pnpm data:game` keeps the Answers of every Puzzle through 30 days from now,
  but those that lost their Trials, and schedules the rest again in a random
  order, new Answers first, with plants spread evenly among the others. Deploy
  within those 30 days, so no Puzzle the deployed data served changes its
  Answer. The build stops if one of the kept Answers left the Guess pool

## Game rules

- Compute every **Split age** on the **Game tree**, which keeps every **Split**
  between two **Clades** of the **Guess pool**
- Keep the **Answer** on the server. The client receives the **Chronogram** with
  the **Answer** hidden, in an order that depends only on the **Guesses**
- Serve no **Puzzle** later than the newest date anywhere on Earth. Keep the
  Answer schedule in the encrypted game data, never in the source
- Don't limit **Guesses** against scripts. A player who scripts only spoils
  their own game
- Show only what the player guessed. The chronogram never names a split or shows
  a clade the player didn't guess. Only the **Clue** names more: the closest
  relative card says when the **Answer** includes the closest **Miss** or is one
  of it, or else the narrowest named group holding both. The **Clue** also names
  the largest named group holding the **Miss** that the **Answer** is outside,
  unless that's a species. An **Uncounted guess** joins the **Chronogram**
  dashed, and gets the same **Clue** about itself. The guess count, the **Share
  text**, and **Stats** leave it out
- Outside **Hard mode**, the 1st, 3rd, 5th, 8th, and 11th counted **Miss** each
  reveal the next of the **Answer**'s five **Answer facts**. Send the client
  only those revealed. **Hard mode** changes no other rule
- A **Clue** comes with **Guess ideas**. Choose them from what the **Clues**
  said alone, never from the **Answer**, and don't show a list that skips the
  **Answer**'s relatives, which would point to its branch. Show none with fewer
  than three members of a group left, or fewer than two bigger groups, since a
  lone one is the **Answer**
- Explain every **Clade** the same way on every **Puzzle**, in **Hard mode**
  too. Serve **Explanations** by OTT alone, so none can depend on the **Answer**
- Never rule out a group the taxonomy puts the **Answer** in, though the tree
  puts it outside, since a **Broken taxon**'s **Placement** is only close

## Conventions

- Use the terms in `glossary.md` exactly in identifiers, tests, docs, and commit
  descriptions. UI copy may use everyday phrasing, as the glossary describes
- Document functions, constants, types, and type members with `/** */` JSDoc
  comments. Use `//` inside function bodies
- Enforce every rule on the server. Hiding a control never replaces a check
- Order each file from callers to the code they call, constants included. Keep a
  definition above code that reads it while the module loads, such as a script's
  top-level steps
- Use `jj`, not `git`

## Testing

- `*.test.ts` files run in Node, colocated with the code they test
