/**
 * Impor data tampilan publik dari dump MySQL frontend PHP lama ke SQLite.
 *
 * Pemakaian:
 *   npx tsx scripts/import-legacy-cctv.ts <path-dump.sql>
 *
 * Dump SQL lama tidak disimpan di repo (backup di folder temp).
 * Tabel yang dibaca: group, cctv, wifi, setting, profile, web_visit (agregat).
 * url_rtsp, user tidak pernah dibaca; baris web_visit tidak disimpan.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { PrismaClient } from "@prisma/client";
import { createVisitAggregator } from "../src/server/legacy/visit-stats";

const prisma = new PrismaClient();

// Mapping legacy id_cctv -> slug portal (18 kamera yang sudah cocok namanya).
const SLUG_BY_LEGACY_ID: Record<number, string> = {
  11: "s4-pasar-sayur",
  2: "s4-yos-sudarso",
  12: "dr-soetomo",
  14: "s3-mayjend-sukowati-asabri",
  9: "s4-gubernur-surya",
  25: "s4-jl-timor-lombok",
  28: "terminal-maospati",
  31: "s4-parang",
  36: "s4-pasar-plaosan",
  45: "s4-kawedanan",
  29: "s4-cepoko",
  30: "s4-milangasri",
  37: "s3-sidorejo",
  39: "s3-polsek-plaosan",
  40: "s4-ngariboyo",
  42: "s3-carat",
  43: "s4-terung",
  44: "s4-polsek-takeran",
};

type Row = Record<string, string | null>;
const WANTED = new Set(["group", "cctv", "wifi", "setting", "profile"]);

function parseRows(body: string): (string | null)[][] {
  const rows: (string | null)[][] = [];
  let cur: (string | null)[] = [];
  let i = 0;
  const n = body.length;
  while (i < n) {
    const c = body[i];
    if (c === "'") {
      i += 1;
      let buf = "";
      while (i < n) {
        const ch = body[i];
        if (ch === "\\" && i + 1 < n) {
          const nx = body[i + 1];
          buf += nx === "n" ? "\n" : nx === "r" ? "\r" : nx === "t" ? "\t" : nx === "0" ? "" : nx;
          i += 2;
          continue;
        }
        if (ch === "'") {
          if (body[i + 1] === "'") {
            buf += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        buf += ch;
        i += 1;
      }
      cur.push(buf);
      continue;
    }
    if (c === "(") {
      cur = [];
      i += 1;
      continue;
    }
    if (c === ")") {
      rows.push(cur);
      cur = [];
      i += 1;
      continue;
    }
    if (c === "," || c === " " || c === "\n" || c === "\r" || c === "\t") {
      i += 1;
      continue;
    }
    let j = i;
    while (j < n && body[j] !== "," && body[j] !== ")") j += 1;
    const tok = body.slice(i, j).trim();
    cur.push(tok === "NULL" ? null : tok);
    i = j;
  }
  return rows;
}

async function readTables(
  file: string,
  onVisitChunk: (chunk: string) => void,
): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  const rl = readline.createInterface({
    input: fs.createReadStream(file, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  let current: { table: string; cols: string[]; body: string } | null = null;
  for await (const line of rl) {
    if (current) {
      if (current.table === "web_visit") {
        onVisitChunk(line);
      } else {
        current.body += "\n" + line;
      }
      if (line.trimEnd().endsWith(");")) {
        if (current.table !== "web_visit") {
          const { table, cols, body } = current;
          out[table] = parseRows(body).map((vals) => {
            const row: Row = {};
            cols.forEach((col, idx) => (row[col] = vals[idx] ?? null));
            return row;
          });
        }
        current = null;
      }
      continue;
    }
    const m = /^INSERT INTO `([^`]+)` \(([^)]+)\) VALUES(.*)$/.exec(line);
    if (!m) continue;
    if (m[1] === "web_visit") {
      const body = m[3];
      onVisitChunk(body);
      if (!line.trimEnd().endsWith(");")) {
        current = { table: "web_visit", cols: [], body: "" };
      }
    } else if (WANTED.has(m[1]) && !out[m[1]]) {
      const cols = m[2].split(",").map((c) => c.trim().replace(/`/g, ""));
      const body = m[3];
      if (line.trimEnd().endsWith(");")) {
        out[m[1]] = parseRows(body).map((vals) => {
          const row: Row = {};
          cols.forEach((col, idx) => (row[col] = vals[idx] ?? null));
          return row;
        });
      } else {
        current = { table: m[1], cols, body };
      }
    }
  }
  rl.close();
  return out;
}

function num(v: string | null | undefined): number {
  const n = Number(v ?? "");
  return Number.isFinite(n) ? n : NaN;
}

async function main() {
  const dumpArg = process.argv[2];
  if (!dumpArg) throw new Error("Path dump SQL wajib: npx tsx scripts/import-legacy-cctv.ts <path-dump.sql>");
  const dumpPath = path.resolve(dumpArg);
  if (!fs.existsSync(dumpPath)) {
    throw new Error(`Dump tidak ditemukan: ${dumpPath}`);
  }
  console.log(`[import] membaca ${dumpPath} ...`);
  const visitAgg = createVisitAggregator();
  const tables = await readTables(dumpPath, (chunk) => visitAgg.addChunk(chunk));
  for (const t of WANTED) {
    if (!tables[t]) console.warn(`[import] tabel ${t} tidak ditemukan di dump`);
  }

  const groups = (tables.group ?? [])
    .filter((r) => r.id_cabang === "1")
    .map((r) => ({
      id: Number(r.id_group),
      cabangId: 1,
      name: (r.nm ?? "").trim(),
      sortOrder: Number.isFinite(num(r.sort)) ? num(r.sort) : 0,
    }));
  const groupNameById = new Map<number, string>();
  for (const r of tables.group ?? []) groupNameById.set(Number(r.id_group), (r.nm ?? "").trim());

  const cctv = (tables.cctv ?? [])
    .filter((r) => r.id_cabang === "1")
    .map((r) => {
      const id = Number(r.id_cctv);
      const slug = SLUG_BY_LEGACY_ID[id];
      if (!slug) return null;
      return {
        id,
        name: (r.nm_cctv ?? "").trim(),
        groupId: Number(r.id_group),
        groupName: groupNameById.get(Number(r.id_group)) ?? "",
        address: (r.almt ?? "").trim(),
        latitude: num(r.latitude),
        longitude: num(r.longitude),
        url: `/api/public/stream/${slug}/hls`,
        sortOrder: Number.isFinite(num(r.sort)) ? num(r.sort) : 0,
        isActive: r.stts === "1",
        portalSlug: slug,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));

  const wifi = (tables.wifi ?? [])
    .filter((r) => r.stts === "1")
    .map((r) => ({
      id: Number(r.id_wifi),
      name: (r.nm_wifi ?? "").trim(),
      ssid: (r.ssid ?? "").trim(),
      password: r.password ?? "",
      address: (r.almt ?? "").trim(),
      latitude: num(r.latitude),
      longitude: num(r.longitude),
    }))
    .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));

  const settingRow = (tables.setting ?? []).find((r) => r.id_cabang === "1");
  const settings = [
    { key: "nm", value: (settingRow?.nm ?? "").trim() },
    { key: "running_text", value: (settingRow?.running_text ?? "").trim() },
  ];

  const profiles = (tables.profile ?? [])
    .filter((r) => Number.isFinite(num(r.id_profile)))
    .map((r) => ({
      id: Number(r.id_profile),
      name: (r.name ?? "").trim(),
      address: (r.almt ?? "").trim(),
      phone: (r.no_telp ?? "").trim(),
      email: (r.email ?? "").trim(),
      logo: (r.logo ?? "").trim(),
      description: (r.deskripsi ?? "").trim(),
      timeZone: (r.time_zone ?? "").trim(),
    }));

  const visitStats = [
    { key: "visits_total", value: visitAgg.counts.visitsTotal },
    { key: "visits_today", value: visitAgg.counts.visitsToday },
    { key: "visits_30d", value: visitAgg.counts.visits30d },
  ];

  await prisma.$transaction([
    prisma.legacyGroup.deleteMany(),
    prisma.legacyCctv.deleteMany(),
    prisma.wifiSpot.deleteMany(),
    prisma.siteSetting.deleteMany(),
    prisma.legacyProfile.deleteMany(),
    prisma.visitStat.deleteMany(),
    ...(groups.length ? [prisma.legacyGroup.createMany({ data: groups })] : []),
    ...(cctv.length ? [prisma.legacyCctv.createMany({ data: cctv })] : []),
    ...(wifi.length ? [prisma.wifiSpot.createMany({ data: wifi })] : []),
    prisma.siteSetting.createMany({ data: settings }),
    ...(profiles.length ? [prisma.legacyProfile.createMany({ data: profiles })] : []),
    prisma.visitStat.createMany({ data: visitStats }),
  ]);

  console.log(
    `[import] selesai: ${groups.length} grup, ${cctv.length} CCTV (${cctv.filter((c) => c.isActive).length} aktif), ${wifi.length} WiFi, ${settings.length} setting, ${profiles.length} profil, kunjungan total=${visitAgg.counts.visitsTotal} hari-ini=${visitAgg.counts.visitsToday} 30hari=${visitAgg.counts.visits30d}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
