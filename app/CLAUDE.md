# app

```
app
├── root.tsx          # Document layout and error boundary
├── app.css           # Fonts and theme colors
├── site.ts           # The site's name and public origin
├── entry.server.tsx  # Renders with the CSP nonce
├── routes/           # One module per route
├── game/             # The server's rules and data: the Game, the Chronogram, and the encrypted data file
├── puzzle/           # Rules the browser and the server share: Puzzle numbers and dates, modes, Time scales, Closeness, the Share text
├── player/           # The browser's side of play: Saved puzzles, settings, the cookie the server renders from, and loading Puzzles, Guess names, and Explanations
└── components/       # UI built on React Aria Components
    ├── ui/           # Building blocks: the sheet, icons, shared classes
    ├── chronogram/   # The Chronogram's view, layout, and Time scale toggle
    ├── header/       # The site header and its sheets
    └── play/         # The guess box, the cards of the player's progress, and the solved card
```

## UI

- `app.css` removes Tailwind's default colors and fonts. Use the theme's:
  `white`, `paper`, `ink`, `muted`, `line`, `accent`, `accent-soft`,
  `closeness-0` to `closeness-4`, and `era` and `era-alt` (only for decoration),
  with `font-sans` and `font-mono`
- Use Tailwind's scales, not arbitrary values such as `text-[13px]`. When a
  scale lacks a value, add it to the theme in `app.css`
- Build interactive controls on React Aria Components
- Show a Clade's name in running text through `CladeName`, which opens its
  Explanation. A chip shows the Explanation's short text instead, since tapping
  it makes a Guess
- Mark keyboard focus with the `focus-ring` utility from `app.css`
- Give each page a `PageTitle`, which sets both its heading and its tab title,
  instead of a `meta` export. The root layout puts `SiteHeader` above every
  page, and its site name isn't a heading. The home page's heading is the
  Puzzle's number and date
- Give each page but the error pages a `PageMeta`, and add each page for search
  results to `public/sitemap.xml`
- Design for a phone first. The layout must work at 360px wide with the keyboard
  open

## Rendering

- Saved puzzles and settings are stored in the browser. The browser copies the
  Time scale and the Saved puzzles of the Puzzle last opened and the newest one
  opened into the `phylogenle` cookie, and the home page's server `loader`
  renders from it. A Puzzle newer than both has no Guesses. For an older Puzzle
  the cookie lacks, the `loader` returns null and the page loads in the browser
- `TIME_ZONE_SCRIPT` in `server/`, inline at the top of `<head>`, writes the
  browser's time zone into the `tz` cookie, which sets the server's today. It
  reloads before the page paints when the page was rendered for another day. The
  content security policy allows it by its hash, so keep it a constant
- The `phylogenle` cookie also holds each Puzzle's progress, so the Past page
  renders on the server. `serializePuzzleCookie` drops the oldest progress to
  keep the cookie under browsers' 4 KB limit
- Render nothing on load that depends on the browser alone. Size and show things
  with CSS, such as container queries and scroll timelines, or pass what the
  server needs through a cookie, such as the time zone the countdown uses
- The home and Past pages set `clientLoader.hydrate`, so their `clientLoader`
  runs after hydration, correcting a render from a stale cookie or the wrong
  time zone and writing the cookie. Don't export a `HydrateFallback` from them,
  which would replace the server's render
- View a Puzzle on the server only through `viewServedPuzzle` in
  `app/game/game.server.ts`, which serves no Puzzle later than the newest one
- Keep `app/game/` out of the browser bundle, since it imports `node:crypto`.
  Import only its types from routes and components. `commons.server.ts` makes
  the build fail when browser code imports more
