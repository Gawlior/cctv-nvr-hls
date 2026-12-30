/**
 * Helper agregasi `web_visit` dari dump legacy + tanggal acuan Asia/Jakarta.
 * visit_time di dump berformat `YYYY-MM-DD HH:MM:SS` dan diasumsikan sudah
 * waktu lokal Asia/Jakarta (sama seperti time_zone profil), jadi tanggal
 * dikomparasi langsung sebagai string YYYY-MM-DD tanpa konversi zona.
 */
export type VisitCounts = {
  visitsTotal: number;
  visitsToday: number;
  visits30d: number;
};

const DATE_TZ = "Asia/Jakarta";

export function jakartaDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DATE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function createVisitAggregator(now: Date = new Date()) {
  const todayKey = jakartaDateKey(now);
  const cutoff30dKey = addDaysKey(todayKey, -29);
  const counts: VisitCounts = { visitsTotal: 0, visitsToday: 0, visits30d: 0 };

  // Ambil timestamp pada field terakhir tuple: 'YYYY-MM-DD HH:MM:SS' diikuti `)`.
  const visitTimeRe = /'(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2}'\)/g;

  function addChunk(chunk: string): void {
    visitTimeRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = visitTimeRe.exec(chunk)) !== null) {
      const day = match[1];
      counts.visitsTotal += 1;
      if (day === todayKey) counts.visitsToday += 1;
      if (day >= cutoff30dKey && day <= todayKey) counts.visits30d += 1;
    }
  }

  return { counts, addChunk, todayKey, cutoff30dKey };
}

export function aggregateVisitTimes(times: string[], now: Date = new Date()): VisitCounts {
  const agg = createVisitAggregator(now);
  for (const time of times) {
    const day = time.slice(0, 10);
    agg.counts.visitsTotal += 1;
    if (day === agg.todayKey) agg.counts.visitsToday += 1;
    if (day >= agg.cutoff30dKey && day <= agg.todayKey) agg.counts.visits30d += 1;
  }
  return agg.counts;
}
