<h1 align="center">
  phylogenle
</h1>

<div align="center">
  <a href="https://github.com/TomerAberbach/phylogenle/actions/workflows/ci.yml">
    <img src="https://github.com/TomerAberbach/phylogenle/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" />
  </a>
  <a href="https://github.com/sponsors/TomerAberbach">
    <img src="https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86" alt="Sponsor" />
  </a>
</div>

<div align="center">
  A daily puzzle on the tree of life.
</div>

<div align="center">
  <a href="#features">Features</a> •
  <a href="#play">Play</a> •
  <a href="#development">Development</a> •
  <a href="#where-the-data-comes-from">Data</a>
</div>

## Features

- **Daily:** each day there’s a mystery
  [clade](https://en.wikipedia.org/wiki/Clade), like owls, roses, or mushrooms.
  A clade is an ancestor and all its descendants. A new puzzle starts at
  midnight in your time zone
- **Dated:** each guess joins a
  [phylogenetic tree](https://en.wikipedia.org/wiki/Phylogenetic_tree) at the
  [most recent common ancestor](https://en.wikipedia.org/wiki/Most_recent_common_ancestor)
  it shares with the mystery clade. The tree is dated in millions of years
- **Zoomed:** the columns are eras and periods of the
  [geologic time scale](https://en.wikipedia.org/wiki/Geologic_time_scale).
  Zoomed widens the stretches of time where your guesses’ ancestors lived, so
  ancestors that lived close together stay apart. To scale draws every million
  years the same width
- **Two modes:** only a closer relative than your best so far counts, unless you
  turn on Hard mode in Settings. In Hard mode, every guess counts, even one that
  isn’t a closer relative
- **Past puzzles:** play any puzzle you missed. Past puzzles don’t count toward
  your streak

## Play

Open [phylogenle.fly.dev](https://phylogenle.fly.dev).

## Development

```sh
$ pnpm install

# Put the key that decrypts the game's data in .env
$ echo 'GAME_DATA_KEY=…' > .env

# Start the app on http://localhost:3000
$ pnpm dev

# Run everything CI runs
$ pnpm check
```

The steps in `scripts/`, run as `pnpm data:*`, build the game's data from the
dated tree and Wikidata.

## Where the data comes from

- **The tree and its dates:** OneZoom’s fully dated tree of life, built from the
  Open Tree of Life
  ([doi:10.5281/zenodo.19049120](https://doi.org/10.5281/zenodo.19049120)),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Many dates are
  estimates
- **Groups that aren’t clades, like conifers:** placed where their members best
  match, using the
  [Open Tree Taxonomy](https://tree.opentreeoflife.org/about/taxonomy-version/ott3.7.3),
  CC0
- **Names:** common and scientific names from
  [Wikidata](https://www.wikidata.org/), CC0, ranked by how many Wikipedias
  cover each. Claude checked which names fit each clade
- **Photos:** from [Wikimedia Commons](https://commons.wikimedia.org/). Each
  photo links to its page, which credits its author and license

## Contributing

Stars are always welcome!

For bugs and feature requests,
[create an issue](https://github.com/TomerAberbach/phylogenle/issues/new).

## License

[MIT](https://github.com/TomerAberbach/phylogenle/blob/main/license) ©
[Tomer Aberbach](https://github.com/TomerAberbach)
