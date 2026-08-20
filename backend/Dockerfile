# Multi-stage: la imagen final no lleva ni el codigo TypeScript ni las dev deps.
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

RUN npx prisma generate --schema=./src/document-processing/infrastructure/persistence/models/schema.prisma
RUN npx tsc

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY src/document-processing/infrastructure/persistence/models ./prisma

# Un solo Dockerfile para los dos servicios de ECS: el comando decide el rol.
# API:    docker run <imagen>
# Worker: docker run <imagen> node build/workers/FileProcessingWorker.js
EXPOSE 8000
USER node
CMD ["node", "build/main/index.js"]
