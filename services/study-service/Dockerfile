FROM node:24-bookworm-slim

ARG SERVICE_NAME
ARG SCHEMA_NAME=study

RUN apt-get update -y \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/services/${SERVICE_NAME}

COPY services/${SERVICE_NAME}/package*.json ./
RUN npm install

COPY prisma/schema/${SCHEMA_NAME} /usr/src/prisma/schema/${SCHEMA_NAME}

COPY services/${SERVICE_NAME}/ ./

# RUN npx prisma generate

EXPOSE 3000
CMD ["npm", "run", "start:dev"]