# syntax=docker/dockerfile:1.4
FROM node:20-slim

WORKDIR /app

RUN npm install -g pnpm

# Copy dependency manifests first (better caching)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/client/package.json ./apps/client/

# Install dependencies with cache
RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    pnpm install

# Copy the rest of the repo
COPY . .

# Build Next.js client
RUN pnpm --filter client build

EXPOSE 3000

CMD ["pnpm", "--filter", "client", "start"]

