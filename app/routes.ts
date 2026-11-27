import { index, route } from '@react-router/dev/routes'
import type { RouteConfig } from '@react-router/dev/routes'

export default [
  index(`routes/home.tsx`),
  route(`archive`, `routes/archive.tsx`),
  route(`about`, `routes/about.tsx`),
  route(`api/puzzles/:puzzle`, `routes/api.puzzle.ts`),
  route(`api/names`, `routes/api.names.ts`),
  route(`api/clades/:ott`, `routes/api.clade.ts`),
  route(`api/short-texts`, `routes/api.short-texts.ts`),
  route(`healthz`, `routes/healthz.ts`),
  route(`*`, `routes/not-found.tsx`),
] satisfies RouteConfig
