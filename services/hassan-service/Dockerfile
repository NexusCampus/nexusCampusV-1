FROM node:24-bookworm-slim AS builder
WORKDIR /workspace

COPY services/hassan-service/package*.json ./services/hassan-service/
RUN cd services/hassan-service && npm ci

COPY prisma ./prisma
COPY services/hassan-service ./services/hassan-service
RUN SERVICE=schedule SCHEDULE_MIGRATE_URL=postgresql://migrator:build@localhost:5432/build npx --prefix services/hassan-service prisma generate --config prisma/prisma.config.ts
RUN cd services/hassan-service && npm run build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /workspace/services/hassan-service/node_modules ./node_modules
COPY --from=builder /workspace/services/hassan-service/package.json ./package.json
COPY --from=builder /workspace/services/hassan-service/dist ./dist
EXPOSE 3002
CMD ["node", "dist/main.js"]
