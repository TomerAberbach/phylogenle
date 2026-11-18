# server

`app.ts` hands requests to React Router with the request's CSP nonce.

- Logs drop query strings and client IP addresses
- The content security policy blocks `<style>` elements, except ones whose hash
  `styleSrc` in `security.ts` lists, such as React Aria's pressable style. When
  a React Aria upgrade fails `e2e/shell.test.ts` with a blocked inline style,
  update the hash from the error
- Key what only HTTPS needs, such as HSTS, `upgrade-insecure-requests`, and
  `trust proxy`, on `isServedOverHttps()` from `app/env.server.ts`. Keep
  `isDevelopment()` for what Vite needs
- Add request middleware after the `/healthz` route in `server.ts`, so Fly.io's
  health checks skip it
