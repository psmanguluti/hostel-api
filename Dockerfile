# ---------- 1. install dependencies ----------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package*.json ./
# Uses the lockfile when present (commit package-lock.json for reproducible builds)
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# ---------- 2. build ----------
FROM deps AS build
COPY . .
RUN npm run build && npm prune --omit=dev

# ---------- 3. small runtime image ----------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tini \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package*.json ./
RUN mkdir -p /app/storage /app/docs && chown -R node:node /app/storage /app/docs
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--"]
# Pending migrations are applied automatically before the server starts listening
CMD ["node", "dist/main.js"]
