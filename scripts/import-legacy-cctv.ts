/**
 * Impor data tampilan publik dari dump MySQL frontend PHP lama ke SQLite.
 *
 * Pemakaian:
 *   npx tsx scripts/import-legacy-cctv.ts [path-dump.sql]
 *
 * Default dump: cctv-frontend/u936013138_cctv.sql (tidak di-commit).
 * Tabel yang dibaca: group, cctv, domain, wifi, setting.
 * url_rtsp, user, web_visit tidak pernah dibaca.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const PORTAL_BASE = "https://cctv.saranganvision.my.id";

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
const WANTED = new Set(["group", "cctv", "domain", "wifi", "setting"]);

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

async function readTables(file: string): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  const rl = readline.createInterface({
    input: fs.createReadStream(file, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  let current: { table: string; cols: string[]; body: string } | null = null;
  for await (const line of rl) {
    if (current) {
      current.body += "\n" + line;
      if (line.trimEnd().endsWith(");")) {
        const { table, cols, body } = current;
        out[table] = parseRows(body).map((vals) => {
          const row: Row = {};
          cols.forEach((col, idx) => (row[col] = vals[idx] ?? null));
          return row;
        });
        current = null;
        if (Object.keys(out).length === WANTED.size) break;
      }
      continue;
    }
    const m = /^INSERT INTO `([^`]+)` \(([^)]+)\) VALUES(.*)$/.exec(line);
    if (m && WANTED.has(m[1]) && !out[m[1]]) {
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

function resolveStreamUrl(domain: string, dir: string): string {
  const d = domain.trim();
  const rawDir = dir.trim().replace(/\\/g, "/");
  let url: string;
  if (/^https?:\/\//i.test(rawDir)) url = rawDir;
  else if (d && rawDir) url = `${d.replace(/\/+$/, "")}/${rawDir.replace(/^\/+/, "")}`;
  else url = /^https?:\/\//i.test(d) ? d : "";
  return /^https?:\/\//i.test(url) ? url : "";
}

async function main() {
  const dumpPath = path.resolve(process.argv[2] ?? "cctv-frontend/u936013138_cctv.sql");
  if (!fs.existsSync(dumpPath)) {
    throw new Error(`Dump tidak ditemukan: ${dumpPath}`);
  }
  console.log(`[import] membaca ${dumpPath} ...`);
  const tables = await readTables(dumpPath);
  for (const t of WANTED) {
    if (!tables[t]) console.warn(`[import] tabel ${t} tidak ditemukan di dump`);
  }

  const domains = new Map<string, string>();
  for (const r of tables.domain ?? []) {
    if (r.id_domain && r.nm) domains.set(r.id_domain, r.nm);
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
      const legacyUrl = resolveStreamUrl(domains.get(r.id_domain ?? "") ?? "", r.url_directory ?? "");
      return {
        id,
        name: (r.nm_cctv ?? "").trim(),
        groupId: Number(r.id_group),
        groupName: groupNameById.get(Number(r.id_group)) ?? "",
        address: (r.almt ?? "").trim(),
        latitude: num(r.latitude),
        longitude: num(r.longitude),
        url: slug ? `${PORTAL_BASE}/api/public/stream/${slug}/hls` : legacyUrl,
        sortOrder: Number.isFinite(num(r.sort)) ? num(r.sort) : 0,
        isActive: r.stts === "1",
        portalSlug: slug ?? null,
      };
    })
    .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && r.url !== "");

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

  await prisma.$transaction([
    prisma.legacyGroup.deleteMany(),
    prisma.legacyCctv.deleteMany(),
    prisma.wifiSpot.deleteMany(),
    prisma.siteSetting.deleteMany(),
  ]);
  await prisma.legacyGroup.createMany({ data: groups });
  await prisma.legacyCctv.createMany({ data: cctv });
  await prisma.wifiSpot.createMany({ data: wifi });
  await prisma.siteSetting.createMany({ data: settings });

  console.log(
    `[import] selesai: ${groups.length} grup, ${cctv.length} CCTV (${cctv.filter((c) => c.isActive).length} aktif), ${wifi.length} WiFi, ${settings.length} setting`,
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
