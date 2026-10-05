FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig*.json ./

# Install dependencies (including devDependencies for build)
RUN npm ci

# Copy source code and prisma schema
COPY src/ src/
COPY prisma/ prisma/
COPY assets/ assets/
COPY seed_role_content.cjs ./seed_role_content.cjs

# Generate prisma client
RUN npx prisma generate

# Build NestJS app
RUN npm run build
RUN npx tsc --ignoreConfig --noEmit false --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --types node --outDir dist-seed --rootDir . prisma/seed.ts

# Keep the migration/seeding CLI out of the long-running API image.
FROM node:22-alpine AS release

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist-seed ./dist-seed
COPY --from=builder /app/prisma ./prisma
COPY assets ./assets
COPY --from=builder /app/seed_role_content.cjs ./seed_role_content.cjs
COPY package*.json ./

RUN mkdir -p /data && chown -R node:node /app /data
USER node

CMD ["sh", "-c", "npx prisma migrate deploy && npm run seed:prod"]

# --- Production Image ---
FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev

# Copy generated prisma client and build output from builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-seed ./dist-seed
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/assets ./assets

RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "run", "start:prod"]
