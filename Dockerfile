FROM node:24-slim AS base
RUN corepack enable && corepack prepare pnpm@12.9.0 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

FROM base
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/server.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/server ./server
# server.ts imports app/env.server.ts directly
COPY --from=build /app/app/env.server.ts ./app/
CMD ["node", "server.ts"]
