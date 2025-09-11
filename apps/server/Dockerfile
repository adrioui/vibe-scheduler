# syntax=docker/dockerfile:1.4
FROM node:20-slim

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy dependency manifests first (better caching)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/

# Install dependencies with cache
RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    pnpm install

# Copy the rest of the repo
COPY . .

# Build server
RUN pnpm --filter server build

EXPOSE 3001

CMD ["node", "apps/server/dist/main.js"]

