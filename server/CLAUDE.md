# server

- Logs drop query strings and client IP addresses
- The content security policy blocks `<style>` elements, except ones whose hash
  `styleSrc` in `security.ts` lists, such as React Aria's pressable style. When
  a React Aria upgrade fails `e2e/shell.test.ts` with a blocked inline style,
  update the hash from the error
- Key what only HTTPS needs, such as HSTS, `upgrade-insecure-requests`, and
  `trust proxy`, on `IS_SERVED_OVER_HTTPS` from `env.ts`. Keep `IS_DEVELOPMENT`
  for what Vite needs
- Add request middleware after the `/healthz` route in `server.ts`, so Fly.io's
  health checks skip it
- `server.ts` loads `server/` as source while running, and the Docker image
  holds only `server/`, `server.ts`, and the build. Import nothing outside
  `server/` from it, except through the build
