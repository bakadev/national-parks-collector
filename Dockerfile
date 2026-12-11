# syntax=docker/dockerfile:1
# Stages: deps -> dev (local hot reload) | build -> runner (production).
# NPS_API_KEY is never an ARG or ENV here. It is supplied at runtime only.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Local development: source is bind-mounted by compose.yaml.
FROM node:24-alpine AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "-H", "0.0.0.0"]

# Production build. Needs devDependencies and scripts/ for the prebuild hook.
FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs
# The nextjs user owns /app: ISR writes pages to .next/server and the image
# optimizer caches into .next/cache at runtime.
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
# Migrations: applied at startup, before the server takes traffic.
COPY --from=build --chown=nextjs:nodejs /app/drizzle ./drizzle
RUN mkdir -p .next/cache && chown nextjs:nodejs .next .next/cache
USER nextjs
EXPOSE 3000
# Keep in sync with the healthcheck in docker-compose.prod.yml.
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=20s \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
