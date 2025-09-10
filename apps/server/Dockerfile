# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy dependency manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy source code for all workspaces
COPY . .

# Install all dependencies and build the 'server' app
RUN pnpm install
RUN pnpm --filter server build


# Stage 2: Production
FROM node:20-alpine

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy dependency manifests from root and the specific app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/

# Install only production dependencies for the 'server' app and its workspace dependencies
RUN pnpm install --prod --filter server

# Copy the built output from the 'builder' stage
COPY --from=builder /app/dist ./dist

EXPOSE 3000

# Start the server
CMD ["node", "dist/apps/server/main.js"]
