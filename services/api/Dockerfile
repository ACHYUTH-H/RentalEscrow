# syntax=docker/dockerfile:1

FROM node:22-slim AS base
RUN corepack enable
WORKDIR /repo

# ---- deps: install full workspace dependencies (needs the workspace
# manifest + lockfile so pnpm can resolve hoisted packages correctly) ----
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY services/api/package.json services/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter=api...

# ---- build: generate the Prisma client and compile TypeScript ----
FROM deps AS build
COPY services/api services/api
WORKDIR /repo/services/api
RUN pnpm exec prisma generate
RUN pnpm run build

# ---- runtime: only the compiled output + production deps ----
FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /repo

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY services/api/package.json services/api/package.json
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter=api... --prod

COPY --from=build /repo/services/api/dist services/api/dist
COPY services/api/prisma services/api/prisma
COPY services/api/prisma.config.ts services/api/prisma.config.ts
RUN cd services/api && pnpm exec prisma generate

WORKDIR /repo/services/api

EXPOSE 5000

# Apply pending migrations, then start the server. Migrations are the
# sole source of truth for schema changes in production — never
# `prisma db push` here.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/server.js"]
