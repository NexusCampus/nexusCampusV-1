ARG NODE_VERSION=24-bookworm-slim

FROM node:${NODE_VERSION} AS builder
ARG ROOT=/build
ARG SERVICE=chat
ARG SERVICE_DIR=services/chat_system/src
WORKDIR ${ROOT}/${SERVICE_DIR}

COPY ${SERVICE_DIR}/package*.json ./
RUN npm ci

COPY prisma/schema/${SERVICE} ${ROOT}/prisma/schema/${SERVICE}
COPY ${SERVICE_DIR}/ ./
RUN npx prisma generate --schema ${ROOT}/prisma/schema/${SERVICE}/schema.prisma
RUN npm run build && npx nest build gateway

FROM node:${NODE_VERSION} AS runner
ARG ROOT=/build
ARG SERVICE_DIR=services/chat_system/src
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder ${ROOT}/${SERVICE_DIR}/node_modules ./node_modules
COPY --from=builder ${ROOT}/${SERVICE_DIR}/generated ./generated
COPY --from=builder ${ROOT}/${SERVICE_DIR}/dist ./dist
COPY --from=builder ${ROOT}/${SERVICE_DIR}/package.json ./package.json

EXPOSE 3000 3001
CMD ["sh", "-c", "node dist/apps/chatsystem/main.js & node dist/apps/gateway/main.js & wait"]