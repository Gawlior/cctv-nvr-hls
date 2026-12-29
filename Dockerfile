# syntax=docker/dockerfile:1
# =============================================================================
# Portal CCTV Publik - multi-stage Dockerfile (Node 22 Alpine)
# =============================================================================
# Target akhir: "runner" (dipakai service app & snapshotter di docker-compose).
# Target lain  : "deps", "builder" (dipakai service tools untuk prisma db push
#                / seed, dan untuk build), "prod-deps".
#
# Build manual:
#   docker build -t portal-cctv-app:local .
#   docker build --target builder -t portal-cctv-tools:local .
# =============================================================================

# ---- deps: seluruh dependency (termasuk prisma CLI & typescript) ------------
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# Salin manifest + schema lebih dulu agar layer npm ci bisa di-cache.
COPY package.json package-lock.json ./
COPY prisma ./prisma

RUN npm ci

# ---- builder: generate Prisma Client + build Next.js (output standalone) ----
FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Pastikan folder public ada (kalau tidak ada di repo, COPY di runner tetap
# berhasil). Bila repo punya public/, isinya sudah ikut tersalin oleh COPY . .
RUN mkdir -p public

# NEXT_PUBLIC_* di-inline oleh Next.js pada saat build, bukan saat runtime.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL

RUN npx prisma generate \
 && npm run build

# ---- prod-deps: hanya dependency produksi (next, tsx, @prisma/client, dll) --
FROM node:22-alpine AS prod-deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY package.json package-lock.json ./
# Sertakan schema agar postinstall @prisma/client tidak gagal saat npm ci.
COPY prisma ./prisma
RUN npm ci --omit=dev

# ---- runner: image akhir untuk service app & snapshotter --------------------
FROM node:22-alpine AS runner

# openssl + libc6-compat: dibutuhkan Prisma engine & beberapa binary Node.
# ffmpeg: dibutuhkan scripts/snapshotter.ts untuk mengambil thumbnail.
RUN apk add --no-cache libc6-compat openssl ffmpeg

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    HOME=/home/nextjs \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false

# User non-root (uid/gid 1001).
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 --ingroup nodejs nextjs

# 1) Dependency produksi lengkap. Ini yang membuat `npx tsx scripts/snapshotter.ts`
#    bekerja tanpa mengunduh apa pun (tsx & @prisma/client ada di dependencies).
COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules

# 2) Output standalone Next.js + aset statis.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# 3) Prisma Client hasil generate (engine linux-musl sesuai image ini).
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma

# 4) Schema/seed Prisma, modul src/lib yang diimpor langsung oleh tsx
#    (snapshotter: crypto + rtsp; seed: auth + crypto + rtsp), dan tsconfig.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/src/lib ./src/lib
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json

# Direktori snapshot & SQLite harus dimiliki user non-root; volume bernama akan
# mewarisi kepemilikan ini saat pertama kali dibuat.
RUN mkdir -p /app/snapshots /app/data /home/nextjs/.npm \
 && chown -R nextjs:nodejs /app/snapshots /app/data /home/nextjs

USER nextjs

EXPOSE 3000

# Default untuk service app. Service snapshotter meng-override command ini.
CMD ["node", "server.js"]
