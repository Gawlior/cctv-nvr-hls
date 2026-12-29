/**
 * Next.js instrumentation: dijalankan sekali saat server start.
 * Dipakai untuk rekonsiliasi path MediaMTX (path bersifat in-memory dan hilang
 * saat MediaMTX restart).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { schedulePathResync } = await import("@/server/stream/resync");
      schedulePathResync();
    } catch (error) {
      console.warn("[instrumentation] gagal memulai resync MediaMTX:", error);
    }
  }
}
