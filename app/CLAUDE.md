# app

```
app
├── root.tsx          # Document layout and error boundary
├── app.css           # Fonts and theme colors
├── components/       # Shared UI built on React Aria Components
├── entry.server.tsx  # Renders with the CSP nonce
└── *.server.ts       # Kept out of the client bundle, such as the game data and its key
```

## UI

- `app.css` removes Tailwind's default colors and fonts. Use the theme's:
  `white`, `paper`, `ink`, `muted`, `line`, `accent`, `accent-soft`,
  `closeness-0` to `closeness-4`, and `era` and `era-alt` (only for decoration),
  with `font-sans` and `font-mono`
- Use Tailwind's scales, not arbitrary values such as `text-[13px]`. When a
  scale lacks a value, add it to the theme in `app.css`
- Build interactive controls on React Aria Components
- Give each page a `PageTitle`, which sets both its heading and its tab title,
  instead of a `meta` export. The root layout puts `SiteHeader` above every
  page, and its site name isn't a heading
- Design for a phone first. The layout must work at 360px wide with the keyboard
  open

## Rendering

- Saved puzzles and settings are stored in the browser. The browser copies the
  open Puzzle's Saved puzzle, the time zone, and the Time scale into the
  `phylogenle` cookie, and the home page's server `loader` renders from it.
  Without the cookie, or for another Puzzle, the `loader` returns null and the
  page loads in the browser
- Keep `app/game.ts` out of the browser bundle, since it imports `node:crypto`.
  Import only its types from shared modules
