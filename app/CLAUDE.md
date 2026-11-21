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
