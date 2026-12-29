import { existsSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth";
import { encryptSecret } from "../src/lib/crypto";
import { mediaMtxPath } from "../src/lib/media";
import { buildRtspUrl } from "../src/lib/rtsp";
import { probeMediaMtx, upsertCameraPath } from "../src/server/stream/mediamtx";

/**
 * Seed idempoten:
 *   npx tsx prisma/seed.ts
 * atau `npm run db:seed`.
 *
 * Env:
 *   SEED_ADMIN_EMAIL (default admin@example.com)
 *   SEED_ADMIN_PASSWORD (default admin12345)
 *   SEED_ADMIN_NAME (default Administrator)
 *   SEED_DEMO=true untuk NVR + 3 kamera demo Yogyakarta.
 */

const DEMO_NVR_ID = "demo-nvr";
const DEMO_NVR_NAME = "NVR Demo";
const DEMO_NVR_HOST = "192.168.1.100";
const DEMO_NVR_PORT = 554;
const DEMO_NVR_USERNAME = "admin";
const DEMO_NVR_PASSWORD = "demo12345";
const DEMO_NVR_BRAND = "dahua";

interface DemoCameraSeed {
  id: string;
  name: string;
  description: string;
  channel: number;
  latitude: number;
  longitude: number;
  category: string;
  sortOrder: number;
}

const DEMO_CAMERAS: DemoCameraSeed[] = [
  {
    id: "demo-cam-1",
    name: "Simpang Malioboro",
    description: "Pantauan kawasan Malioboro, Yogyakarta",
    channel: 1,
    latitude: -7.7956,
    longitude: 110.3695,
    category: "lalu-lintas",
    sortOrder: 1,
  },
  {
    id: "demo-cam-2",
    name: "Tugu Yogyakarta",
    description: "Pantauan Simpang Tugu Pal Putih, Yogyakarta",
    channel: 2,
    latitude: -7.7828,
    longitude: 110.3671,
    category: "fasilitas",
    sortOrder: 2,
  },
  {
    id: "demo-cam-3",
    name: "Kawasan UGM",
    description: "Pantauan kawasan Kampus UGM, Yogyakarta",
    channel: 3,
    latitude: -7.7713,
    longitude: 110.3777,
    category: "lain",
    sortOrder: 3,
  },
];

/**
 * Muat .env dari root project untuk variabel yang belum ada di environment
 * (variabel environment yang sudah di-set tidak ditimpa).
 */
function loadEnvFile(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const processWithLoader = process as NodeJS.Process & {
    loadEnvFile?: (filePath?: string) => void;
  };
  if (typeof processWithLoader.loadEnvFile === "function") {
    try {
      processWithLoader.loadEnvFile(envPath);
    } catch {
      // .env rusak / tidak terbaca: lanjutkan dengan env yang ada.
    }
  }
}

async function seedAdmin(prisma: PrismaClient): Promise<void> {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
  const configuredPassword = process.env.SEED_ADMIN_PASSWORD;
  const password = configuredPassword || "admin12345";
  const name = process.env.SEED_ADMIN_NAME || "Administrator";
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    if (!configuredPassword || password.length < 12 || password === "admin12345") {
      throw new Error(
        "Di production, SEED_ADMIN_PASSWORD wajib diisi (minimal 12 karakter) dan bukan nilai default admin12345.",
      );
    }
    if (process.env.SEED_DEMO === "true") {
      throw new Error("SEED_DEMO=true tidak diizinkan di production");
    }
  }

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    // Jangan reset password admin yang sudah ada saat seed diulang.
    const user = await prisma.user.update({
      where: { email },
      data: { name, role: "admin" },
      select: { email: true, role: true },
    });
    console.log(`[seed] admin sudah ada: ${user.email} (role=${user.role}); password tidak diubah`);
    return;
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, name, role: "admin", password: passwordHash },
    select: { email: true, role: true },
  });
  console.log(`[seed] admin dibuat: ${user.email} (role=${user.role})`);
}

async function seedDemo(prisma: PrismaClient): Promise<void> {
  const nvrFields = {
    name: DEMO_NVR_NAME,
    host: DEMO_NVR_HOST,
    port: DEMO_NVR_PORT,
    username: DEMO_NVR_USERNAME,
    password: encryptSecret(DEMO_NVR_PASSWORD),
    brand: DEMO_NVR_BRAND,
  };

  await prisma.nvr.upsert({
    where: { id: DEMO_NVR_ID },
    update: nvrFields,
    create: { id: DEMO_NVR_ID, ...nvrFields },
  });
  console.log(`[seed] NVR demo siap: ${DEMO_NVR_ID} (${DEMO_NVR_NAME})`);

  const seededPaths: Array<{ path: string; rtspUrl: string }> = [];

  for (const cam of DEMO_CAMERAS) {
    const plaintextRtsp = buildRtspUrl({
      brand: DEMO_NVR_BRAND,
      host: DEMO_NVR_HOST,
      port: DEMO_NVR_PORT,
      username: DEMO_NVR_USERNAME,
      password: DEMO_NVR_PASSWORD,
      channel: cam.channel,
      streamType: "sub",
    });

    const cameraFields = {
      name: cam.name,
      description: cam.description,
      nvrId: DEMO_NVR_ID,
      channel: cam.channel,
      streamType: "sub",
      rtspUrl: encryptSecret(plaintextRtsp),
      latitude: cam.latitude,
      longitude: cam.longitude,
      category: cam.category,
      isPublic: true,
      isActive: true,
      sortOrder: cam.sortOrder,
    };

    // Upsert berdasarkan unique (nvrId, channel) agar aman dijalankan berulang;
    // id deterministik hanya dipakai saat create.
    const camera = await prisma.camera.upsert({
      where: { nvrId_channel: { nvrId: DEMO_NVR_ID, channel: cam.channel } },
      update: cameraFields,
      create: { id: cam.id, ...cameraFields },
      select: { id: true },
    });
    seededPaths.push({ path: mediaMtxPath(camera.id), rtspUrl: plaintextRtsp });
  }

  console.log(`[seed] ${DEMO_CAMERAS.length} kamera demo siap`);

  // Daftarkan path demo ke MediaMTX bila sedang berjalan (best-effort; bila
  // belum berjalan, resync startup aplikasi yang akan mendaftarkannya).
  if (await probeMediaMtx()) {
    let registered = 0;
    for (const entry of seededPaths) {
      const res = await upsertCameraPath(entry);
      if (res.ok) registered += 1;
      else console.warn(`[seed] gagal mendaftarkan path ${entry.path}: ${res.error ?? "unknown"}`);
    }
    console.log(`[seed] ${registered}/${seededPaths.length} path MediaMTX demo terdaftar`);
  } else {
    console.log(
      "[seed] MediaMTX belum berjalan; path kamera akan disinkronkan otomatis saat aplikasi start",
    );
  }
}

async function main(): Promise<void> {
  loadEnvFile();
  const prisma = new PrismaClient();
  try {
    await seedAdmin(prisma);
    if (process.env.SEED_DEMO === "true") {
      await seedDemo(prisma);
    } else {
      console.log("[seed] SEED_DEMO bukan 'true'; data demo dilewati");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("[seed] gagal:", error);
  process.exitCode = 1;
});
