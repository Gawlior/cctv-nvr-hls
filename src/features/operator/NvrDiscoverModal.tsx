"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, Loader2, Plus, Search } from "lucide-react";
import { ApiClientError, errorMessage, postJson } from "@/lib/api-client";
import type { CameraAdmin, NvrAdmin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/operator/Alert";
import { Modal } from "@/components/operator/Modal";
import {
  discoverNvrCameras,
  type DiscoverStreamType,
  type NvrDiscoverResult,
} from "./nvr-discover";

export interface NvrDiscoverModalProps {
  open: boolean;
  nvr: NvrAdmin | null;
  onClose: () => void;
  onImported: (added: number, skipped: number) => void;
}

interface ImportSummary {
  added: number;
  skipped: number;
  errors: string[];
}

export function NvrDiscoverModal({ open, nvr, onClose, onImported }: NvrDiscoverModalProps) {
  const router = useRouter();
  const [maxChannels, setMaxChannels] = useState("32");
  const [streamType, setStreamType] = useState<DiscoverStreamType>("sub");
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<NvrDiscoverResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [names, setNames] = useState<Record<number, string>>({});
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<ImportSummary | null>(null);

  useEffect(() => {
    if (!open) return;
    setMaxChannels("32");
    setStreamType("sub");
    setScanning(false);
    setResult(null);
    setError(null);
    setSelected(new Set());
    setNames({});
    setImporting(false);
    setImported(null);
  }, [open, nvr]);

  async function handleScan() {
    if (!nvr) return;
    const max = Number(maxChannels);
    if (!Number.isInteger(max) || max < 1 || max > 64) {
      setError("Jumlah channel harus bilangan bulat 1–64.");
      return;
    }
    setError(null);
    setImported(null);
    setResult(null);
    setSelected(new Set());
    setNames({});
    setScanning(true);
    try {
      const data = await discoverNvrCameras(nvr.id, max, streamType);
      setResult(data);
      const selectable = data.found.filter((camera) => !camera.alreadyRegistered);
      setSelected(new Set(selectable.map((camera) => camera.channel)));
      const nextNames: Record<number, string> = {};
      for (const camera of data.found) nextNames[camera.channel] = camera.suggestedName;
      setNames(nextNames);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setError(errorMessage(err));
    } finally {
      setScanning(false);
    }
  }

  function toggleChannel(channel: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(channel)) next.delete(channel);
      else next.add(channel);
      return next;
    });
  }

  function selectAll(checked: boolean) {
    if (!result) return;
    setSelected(
      checked
        ? new Set(
            result.found.filter((camera) => !camera.alreadyRegistered).map((camera) => camera.channel),
          )
        : new Set(),
    );
  }

  async function handleImport() {
    if (!nvr || !result || selected.size === 0) return;
    setImporting(true);
    setError(null);
    setImported(null);

    let added = 0;
    let skipped = 0;
    const errors: string[] = [];
    const addedChannels: number[] = [];

    const targets = result.found.filter(
      (camera) => selected.has(camera.channel) && !camera.alreadyRegistered,
    );

    for (const camera of targets) {
      const name = (names[camera.channel] ?? camera.suggestedName).trim() || camera.suggestedName;
      try {
        await postJson<CameraAdmin>("/api/cameras", {
          name,
          nvrId: nvr.id,
          channel: camera.channel,
          streamType: camera.streamType,
          isPublic: true,
          isActive: true,
          sortOrder: camera.channel,
        });
        added += 1;
        addedChannels.push(camera.channel);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace("/admin/login");
          return;
        }
        if (err instanceof ApiClientError && err.status === 409) {
          skipped += 1;
        } else {
          errors.push(`Channel ${camera.channel}: ${errorMessage(err)}`);
        }
      }
    }

    setImporting(false);
    setImported({ added, skipped, errors });
    if (added > 0) {
      setResult((prev) =>
        prev
          ? {
              ...prev,
              found: prev.found.map((camera) =>
                addedChannels.includes(camera.channel)
                  ? { ...camera, alreadyRegistered: true }
                  : camera,
              ),
            }
          : prev,
      );
      setSelected(new Set());
      onImported(added, skipped);
    }
  }

  const selectableCount = result
    ? result.found.filter((camera) => !camera.alreadyRegistered).length
    : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={nvr ? `Scan Kamera — ${nvr.name}` : "Scan Kamera"}
      description={
        nvr
          ? `Verifikasi login RTSP dan deteksi channel kamera di ${nvr.host}:${nvr.port}. Kredensial diambil dari NVR tersimpan.`
          : undefined
      }
      size="lg"
      closeDisabled={importing}
    >
      <div className="space-y-4">
        {error ? (
          <Alert tone="error" title="Scan gagal" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {imported ? (
          <Alert
            tone={imported.errors.length > 0 ? "warning" : imported.added > 0 ? "success" : "info"}
            title={
              imported.added > 0
                ? `${imported.added} kamera ditambahkan${imported.skipped > 0 ? `, ${imported.skipped} dilewati (sudah ada)` : ""}`
                : "Tidak ada kamera yang ditambahkan"
            }
            onDismiss={() => setImported(null)}
          >
            {imported.errors.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-xs">
                {imported.errors.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>Kamera baru sudah terdaftar dan siap ditonton dari portal publik.</p>
            )}
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-[140px_180px_auto] sm:items-end">
          <div>
            <label htmlFor="discover-max-channels" className="label-base">
              Cek channel 1 s/d
            </label>
            <input
              id="discover-max-channels"
              type="number"
              min={1}
              max={64}
              step={1}
              inputMode="numeric"
              value={maxChannels}
              onChange={(event) => setMaxChannels(event.target.value)}
              disabled={scanning || importing}
              className="input-base"
            />
          </div>
          <div>
            <label htmlFor="discover-stream-type" className="label-base">
              Tipe stream
            </label>
            <select
              id="discover-stream-type"
              value={streamType}
              onChange={(event) => setStreamType(event.target.value === "main" ? "main" : "sub")}
              disabled={scanning || importing}
              className="input-base"
            >
              <option value="sub">Sub Stream (disarankan)</option>
              <option value="main">Main Stream</option>
            </select>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void handleScan()}
            disabled={scanning || importing || !nvr}
          >
            {scanning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            {scanning ? "Memindai..." : "Scan Kamera"}
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Scan melakukan login RTSP ke setiap channel. Channel kosong dilewati. Semakin besar jumlah
          channel, semakin lama prosesnya (biasanya beberapa detik untuk NVR lokal).
        </p>

        {result ? (
          <div className="space-y-3">
            <Alert
              tone={result.authenticated ? "success" : "error"}
              title={
                result.authenticated
                  ? `Login RTSP berhasil · ${result.found.length} kamera ditemukan`
                  : "Login RTSP gagal"
              }
            >
              <p>{result.message}</p>
              <p className="mt-1 text-xs opacity-80">
                Channel dicek: {result.checkedChannels} · durasi {(result.durationMs / 1000).toFixed(1)} detik
                {result.statusCode ? ` · status ${result.statusCode} ${result.statusText}` : ""}
              </p>
            </Alert>

            {result.found.length > 0 ? (
              <div className="rounded-xl border border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectableCount > 0 && selected.size === selectableCount}
                      onChange={(event) => selectAll(event.target.checked)}
                      disabled={selectableCount === 0 || importing}
                      className="h-4 w-4 accent-cyan-400"
                    />
                    Pilih semua yang belum terdaftar
                  </label>
                  <span>
                    Terpilih {selected.size} dari {selectableCount} channel baru
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-ink-900 text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <th scope="col" className="px-3.5 py-2 font-medium">
                          Pilih
                        </th>
                        <th scope="col" className="px-3.5 py-2 font-medium">
                          Channel
                        </th>
                        <th scope="col" className="px-3.5 py-2 font-medium">
                          Nama kamera
                        </th>
                        <th scope="col" className="px-3.5 py-2 font-medium">
                          Track
                        </th>
                        <th scope="col" className="px-3.5 py-2 font-medium">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.found.map((camera) => {
                        const disabled = camera.alreadyRegistered || importing;
                        const checked = selected.has(camera.channel);
                        return (
                          <tr
                            key={camera.channel}
                            className="border-t border-white/5 hover:bg-white/[0.02]"
                          >
                            <td className="px-3.5 py-2">
                              <input
                                type="checkbox"
                                aria-label={`Pilih channel ${camera.channel}`}
                                checked={checked}
                                disabled={disabled}
                                onChange={() => toggleChannel(camera.channel)}
                                className="h-4 w-4 accent-cyan-400 disabled:opacity-40"
                              />
                            </td>
                            <td className="px-3.5 py-2 font-mono text-xs text-slate-200">
                              {camera.channel}
                            </td>
                            <td className="px-3.5 py-2">
                              <input
                                type="text"
                                aria-label={`Nama kamera channel ${camera.channel}`}
                                value={names[camera.channel] ?? camera.suggestedName}
                                onChange={(event) =>
                                  setNames((prev) => ({
                                    ...prev,
                                    [camera.channel]: event.target.value,
                                  }))
                                }
                                disabled={disabled}
                                maxLength={120}
                                className="input-base py-1.5 text-xs disabled:opacity-60"
                              />
                              <p className="mt-1 break-all font-mono text-[10px] text-slate-500">
                                {camera.rtspUrlMasked}
                              </p>
                            </td>
                            <td className="px-3.5 py-2 text-xs text-slate-400">
                              {camera.tracks.length > 0 ? camera.tracks.join(", ") : "-"}
                            </td>
                            <td className="px-3.5 py-2">
                              {camera.alreadyRegistered ? (
                                <span className="badge border-white/10 bg-white/5 text-slate-300">
                                  Sudah terdaftar
                                </span>
                              ) : (
                                <span className="badge border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  Ditemukan
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Kamera baru masuk sebagai publik & aktif (bisa diubah di menu Kamera).
          </p>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={importing}>
              Tutup
            </button>
            <button
              type="button"
              className={cn("btn-primary", selected.size === 0 ? "opacity-60" : "")}
              onClick={() => void handleImport()}
              disabled={importing || scanning || selected.size === 0}
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {importing ? "Menambahkan..." : `Tambah ${selected.size} Kamera`}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
