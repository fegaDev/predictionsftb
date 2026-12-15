# Build: instala dependencias (con compilación nativa de better-sqlite3),
# compila el frontend y deja el árbol listo para producción.
FROM node:22-bookworm-slim AS builder
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Runtime: misma base (glibc compatible con el módulo nativo compilado).
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app ./
EXPOSE 8080
CMD ["node", "backend/src/server.js"]
