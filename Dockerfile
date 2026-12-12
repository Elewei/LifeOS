# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile
COPY apps apps
COPY packages packages
RUN pnpm --filter @lifeos/shared build \
  && pnpm --filter @lifeos/api exec prisma generate \
  && pnpm --filter @lifeos/api build \
  && pnpm --filter @lifeos/web build

FROM node:22-bookworm-slim AS production
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates gosu \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app /app
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV NODE_ENV=production \
    LIFEOS_SERVE_WEB=1 \
    LIFEOS_WEB_DIST=/app/apps/web/dist \
    PORT=8080 \
    DATABASE_URL=file:/data/lifeos.db \
    NODE_OPTIONS=--max-old-space-size=160
EXPOSE 8080
ENTRYPOINT ["/entrypoint.sh"]
