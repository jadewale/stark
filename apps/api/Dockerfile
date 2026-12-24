# Build context is the repo root: fly deploy --config apps/api/fly.toml
FROM node:24-slim AS base
RUN corepack enable

# Keep only the api and the workspace packages it depends on.
FROM base AS prune
WORKDIR /repo
COPY . .
RUN npx -y turbo@2.11.17 prune api --docker

FROM base AS build
WORKDIR /repo
COPY --from=prune /repo/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
RUN pnpm turbo run build --filter=api
# Self-contained folder with dist + production node_modules only.
RUN pnpm --filter=api deploy --prod --legacy /prod/api

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /prod/api .
EXPOSE 3001
CMD ["node", "dist/main.js"]
