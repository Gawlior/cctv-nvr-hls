"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, RotateCcw, Save } from "lucide-react";
import { ApiClientError, errorMessage, getJson, postJson, putJson } from "@/lib/api-client";
import type { CameraAdmin, CameraInput, NvrAdmin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/operator/Alert";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";

const CATEGORY_OPTIONS = [
  { value: "", label: "Tanpa kategori" },
  { value: "lalu-lintas", label: "Lalu Lintas" },
  { value: "fasilitas", label: "Fasilitas Publik" },
  { value: "lain", label: "Lainnya" },
] as const;

interface CameraFormState {
  slug: string;
  name: string;
  description: string;
  nvrId: string;
  channel: string;
  streamType: "main" | "sub";
  category: string;
  latitude: string;
  longitude: string;
  isPublic: boolean;
  isActive: boolean;
  sortOrder: string;
  rtspUrl: string;
}

type FieldErrors = Partial<Record<keyof CameraFormState, string>>;

function emptyForm(): CameraFormState {
  return {
    slug: "",
    name: "",
    description: "",
    nvrId: "",
    channel: "1",
    streamType: "sub",
    category: "",
    latitude: "",
    longitude: "",
    isPublic: true,
    isActive: true,
    sortOrder: "0",
    rtspUrl: "",
  };
}

function validateForm(form: CameraFormState): FieldErrors {
  const errors: FieldErrors = {};

  const slug = form.slug.trim();
  if (slug && !/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) {
    errors.slug = "Slug URL hanya boleh huruf kecil, angka, dan tanda hubung (2–49 karakter).";
  }

  const name = form.name.trim();
  if (!name) errors.name = "Nama kamera wajib diisi.";
  else if (name.length < 2) errors.name = "Nama minimal 2 karakter.";
  else if (name.length > 120) errors.name = "Nama maksimal 120 karakter.";

  if (form.description.trim().length > 2000) {
    errors.description = "Deskripsi maksimal 2000 karakter.";
  }

  if (!form.nvrId) errors.nvrId = "NVR wajib dipilih.";

  const channelText = form.channel.trim();
  const channel = Number(channelText);
  if (!channelText || !Number.isInteger(channel) || channel < 1 || channel > 256) {
    errors.channel = "Channel harus bilangan bulat 1–256.";
  }

  if (form.latitude.trim() !== "") {
    const latitude = Number(form.latitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.latitude = "Latitude harus berupa angka antara -90 dan 90.";
    }
  }

  if (form.longitude.trim() !== "") {
    const longitude = Number(form.longitude);
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.longitude = "Longitude harus berupa angka antara -180 dan 180.";
    }
  }

  if (form.sortOrder.trim() !== "") {
    const sortOrder = Number(form.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
      errors.sortOrder = "Urutan harus bilangan bulat 0–9999.";
    }
  }

  const rtspUrl = form.rtspUrl.trim();
  if (rtspUrl && !/^rtsp:\/\//i.test(rtspUrl)) {
    errors.rtspUrl = "URL RTSP harus diawali rtsp://";
  }

  return errors;
}

export interface CameraFormProps {
  mode: "create" | "edit";
  cameraId?: string;
}

export function CameraForm({ mode, cameraId }: CameraFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<CameraFormState>(emptyForm);
  const [nvrs, setNvrs] = useState<NvrAdmin[]>([]);
  const [maskedRtsp, setMaskedRtsp] = useState<string | null>(null);
  const [fallbackNvrLabel, setFallbackNvrLabel] = useState("");
  const [initializing, setInitializing] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nvrsError, setNvrsError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setInitializing(true);
    setLoadError(null);
    setNvrsError(null);

    const [nvrsResult, cameraResult] = await Promise.allSettled([
      getJson<NvrAdmin[]>("/api/nvrs"),
      mode === "edit" && cameraId
        ? getJson<CameraAdmin>(`/api/cameras/${encodeURIComponent(cameraId)}`)
        : Promise.resolve(null),
    ]);

    const unauthorized = [nvrsResult, cameraResult].some(
      (result) =>
        result.status === "rejected" &&
        result.reason instanceof ApiClientError &&
        result.reason.status === 401,
    );
    if (unauthorized) {
      router.replace("/auth");
      return;
    }

    if (nvrsResult.status === "fulfilled") {
      setNvrs(Array.isArray(nvrsResult.value) ? nvrsResult.value : []);
    } else {
      setNvrsError(errorMessage(nvrsResult.reason));
    }

    if (mode === "edit") {
      if (cameraResult.status === "fulfilled" && cameraResult.value) {
        const camera = cameraResult.value;
        setForm({
          slug: camera.slug ?? "",
          name: camera.name ?? "",
          description: camera.description ?? "",
          nvrId: camera.nvrId ?? "",
          channel: String(camera.channel ?? 1),
          streamType: camera.streamType === "main" ? "main" : "sub",
          category: camera.category ?? "",
          latitude:
            camera.latitude !== null && camera.latitude !== undefined
              ? String(camera.latitude)
              : "",
          longitude:
            camera.longitude !== null && camera.longitude !== undefined
              ? String(camera.longitude)
              : "",
          isPublic: Boolean(camera.isPublic),
          isActive: Boolean(camera.isActive),
          sortOrder: String(camera.sortOrder ?? 0),
          rtspUrl: "",
        });
        setMaskedRtsp(camera.rtspUrlMasked ?? null);
        setFallbackNvrLabel(camera.nvrId ? camera.nvrName ?? camera.nvrId : "");
      } else if (cameraResult.status === "rejected") {
        const reason = cameraResult.reason;
        setLoadError(
          reason instanceof ApiClientError && reason.status === 404
            ? "Kamera tidak ditemukan atau sudah dihapus."
            : errorMessage(reason),
        );
      } else {
        setLoadError("Data kamera tidak tersedia.");
      }
    }

    setInitializing(false);
  }, [mode, cameraId, router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function updateField<K extends keyof CameraFormState>(key: K, value: CameraFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const errors = validateForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Periksa kembali isian formulir yang ditandai.");
      return;
    }

    const latitudeText = form.latitude.trim();
    const longitudeText = form.longitude.trim();
    const sortOrderText = form.sortOrder.trim();

    const payload: CameraInput = {
      slug: form.slug.trim() || null,
      name: form.name.trim(),
      description: form.description.trim() ? form.description.trim() : null,
      nvrId: form.nvrId,
      channel: Number(form.channel),
      streamType: form.streamType,
      category: form.category ? form.category : null,
      latitude: latitudeText === "" ? null : Number(latitudeText),
      longitude: longitudeText === "" ? null : Number(longitudeText),
      isPublic: form.isPublic,
      isActive: form.isActive,
      sortOrder: sortOrderText === "" ? 0 : Number(sortOrderText),
    };

    const rtspUrl = form.rtspUrl.trim();
    if (rtspUrl) payload.rtspUrl = rtspUrl;

    setSubmitting(true);
    try {
      if (mode === "edit") {
        if (!cameraId) throw new Error("ID kamera tidak ditemukan.");
        await putJson<CameraAdmin>(`/api/cameras/${encodeURIComponent(cameraId)}`, payload);
      } else {
        await postJson<CameraAdmin>("/api/cameras", payload);
      }
      router.push("/admin/cameras");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      setSubmitting(false);
      if (err instanceof ApiClientError && err.status === 409) {
        setFormError(
          `Konflik: ${err.message || "Kombinasi NVR dan channel sudah dipakai kamera lain."}`,
        );
      } else {
        setFormError(errorMessage(err));
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (initializing) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 shadow-sm">
        <LoadingSpinner label={mode === "edit" ? "Memuat data kamera..." : "Menyiapkan formulir..."} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Alert tone="error" title="Gagal memuat data kamera">
          {loadError}
        </Alert>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => void loadData()}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Coba Lagi
          </button>
          <Link href="/admin/cameras" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Daftar Kamera
          </Link>
        </div>
      </div>
    );
  }

  const hasKnownCategory = CATEGORY_OPTIONS.some((option) => option.value === form.category);
  const showFallbackNvr = form.nvrId !== "" && !nvrs.some((nvr) => nvr.id === form.nvrId);
  const inputClass = (error?: string) =>
    cn(
      "input-base",
      error ? "border-red-500/60 focus:border-red-500/70 focus:ring-red-500/20" : "",
    );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError ? (
        <Alert tone="error" title="Gagal menyimpan kamera">
          {formError}
        </Alert>
      ) : null}

      {nvrsError ? (
        <Alert tone="warning" title="Gagal memuat daftar NVR">
          {nvrsError}. Pastikan backend berjalan, lalu muat ulang halaman ini.
        </Alert>
      ) : null}

      {!nvrsError && nvrs.length === 0 ? (
        <Alert tone="info">
          Belum ada NVR terdaftar.{" "}
          <Link
            href="/admin/nvrs"
            className="font-semibold text-blue-600 underline decoration-blue-500/40 underline-offset-2 hover:text-blue-700"
          >
            Tambahkan NVR terlebih dahulu
          </Link>{" "}
          sebelum membuat kamera.
        </Alert>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
            Informasi Kamera
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Nama dan deskripsi yang tampil di panel operator serta portal publik.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="camera-name" className="label-base">
              Nama Kamera <span className="text-red-600">*</span>
            </label>
            <input
              id="camera-name"
              name="name"
              type="text"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="mis. Simpang Malioboro"
              maxLength={120}
              autoComplete="off"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "camera-name-error" : undefined}
              className={inputClass(fieldErrors.name)}
            />
            {fieldErrors.name ? (
              <p id="camera-name-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="camera-slug" className="label-base">
              Slug URL (opsional)
            </label>
            <input
              id="camera-slug"
              name="slug"
              type="text"
              value={form.slug}
              onChange={(event) => updateField("slug", event.target.value)}
              placeholder="mis. s4-pasar-sayur"
              maxLength={49}
              autoComplete="off"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.slug)}
              aria-describedby={fieldErrors.slug ? "camera-slug-error" : "camera-slug-help"}
              className={cn(inputClass(fieldErrors.slug), "font-mono text-xs")}
            />
            {fieldErrors.slug ? (
              <p id="camera-slug-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.slug}
              </p>
            ) : (
              <p id="camera-slug-help" className="mt-1.5 text-xs text-slate-500">
                Huruf kecil, angka, dan tanda hubung (mis. <code className="font-mono">s4-pasar-sayur</code>).
                Kosongkan untuk memakai ID kamera saja.
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="camera-description" className="label-base">
              Deskripsi
            </label>
            <textarea
              id="camera-description"
              name="description"
              rows={3}
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              placeholder="Lokasi atau keterangan tambahan (opsional)"
              maxLength={2000}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? "camera-description-error" : undefined}
              className={cn(inputClass(fieldErrors.description), "resize-y")}
            />
            {fieldErrors.description ? (
              <p id="camera-description-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="camera-category" className="label-base">
              Kategori
            </label>
            <select
              id="camera-category"
              name="category"
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
              disabled={submitting}
              className="input-base"
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value || "none"} value={option.value}>
                  {option.label}
                </option>
              ))}
              {form.category && !hasKnownCategory ? (
                <option value={form.category}>{form.category}</option>
              ) : null}
            </select>
          </div>

          <div>
            <label htmlFor="camera-sort-order" className="label-base">
              Urutan Tampil
            </label>
            <input
              id="camera-sort-order"
              name="sortOrder"
              type="number"
              min={0}
              max={9999}
              step={1}
              value={form.sortOrder}
              onChange={(event) => updateField("sortOrder", event.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.sortOrder)}
              aria-describedby={fieldErrors.sortOrder ? "camera-sort-order-error" : "camera-sort-order-help"}
              className={inputClass(fieldErrors.sortOrder)}
            />
            {fieldErrors.sortOrder ? (
              <p id="camera-sort-order-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.sortOrder}
              </p>
            ) : (
              <p id="camera-sort-order-help" className="mt-1.5 text-xs text-slate-500">
                Angka kecil tampil lebih dulu di portal publik.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
            Sumber Stream
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Petakan kamera ke channel NVR. Path MediaMTX dibuat otomatis oleh backend.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="camera-nvr" className="label-base">
              NVR <span className="text-red-600">*</span>
            </label>
            <select
              id="camera-nvr"
              name="nvrId"
              value={form.nvrId}
              onChange={(event) => updateField("nvrId", event.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.nvrId)}
              aria-describedby={fieldErrors.nvrId ? "camera-nvr-error" : undefined}
              className={inputClass(fieldErrors.nvrId)}
            >
              <option value="">Pilih NVR</option>
              {showFallbackNvr ? (
                <option value={form.nvrId}>{fallbackNvrLabel || form.nvrId}</option>
              ) : null}
              {nvrs.map((nvr) => (
                <option key={nvr.id} value={nvr.id}>
                  {nvr.name} ({nvr.host}:{nvr.port})
                </option>
              ))}
            </select>
            {fieldErrors.nvrId ? (
              <p id="camera-nvr-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.nvrId}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="camera-channel" className="label-base">
              Channel <span className="text-red-600">*</span>
            </label>
            <input
              id="camera-channel"
              name="channel"
              type="number"
              min={1}
              max={256}
              step={1}
              inputMode="numeric"
              value={form.channel}
              onChange={(event) => updateField("channel", event.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.channel)}
              aria-describedby={fieldErrors.channel ? "camera-channel-error" : "camera-channel-help"}
              className={inputClass(fieldErrors.channel)}
            />
            {fieldErrors.channel ? (
              <p id="camera-channel-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.channel}
              </p>
            ) : (
              <p id="camera-channel-help" className="mt-1.5 text-xs text-slate-500">
                Nomor channel kamera pada NVR (mulai dari 1).
              </p>
            )}
          </div>

          <div>
            <label htmlFor="camera-stream-type" className="label-base">
              Tipe Stream
            </label>
            <select
              id="camera-stream-type"
              name="streamType"
              value={form.streamType}
              onChange={(event) =>
                updateField("streamType", event.target.value === "main" ? "main" : "sub")
              }
              disabled={submitting}
              className="input-base"
            >
              <option value="sub">Sub Stream — hemat bandwidth</option>
              <option value="main">Main Stream — kualitas penuh</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="camera-rtsp" className="label-base">
              URL RTSP (opsional)
            </label>
            <input
              id="camera-rtsp"
              name="rtspUrl"
              type="text"
              spellCheck={false}
              autoComplete="off"
              value={form.rtspUrl}
              onChange={(event) => updateField("rtspUrl", event.target.value)}
              placeholder="Kosongkan untuk otomatis dari NVR"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.rtspUrl)}
              aria-describedby={fieldErrors.rtspUrl ? "camera-rtsp-error" : "camera-rtsp-help"}
              className={cn(inputClass(fieldErrors.rtspUrl), "font-mono text-xs")}
            />
            {fieldErrors.rtspUrl ? (
              <p id="camera-rtsp-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.rtspUrl}
              </p>
            ) : null}
            <div id="camera-rtsp-help" className="mt-1.5 space-y-1 text-xs text-slate-500">
              {maskedRtsp ? (
                <p>
                  URL RTSP saat ini:{" "}
                  <span className="break-all font-mono text-slate-600">{maskedRtsp}</span>
                </p>
              ) : null}
              <p>
                Kosongkan untuk otomatis dari NVR. Isi hanya jika kamera memerlukan URL RTSP
                khusus (diawali <code className="font-mono text-slate-600">rtsp://</code>).
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
            Lokasi &amp; Visibilitas
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Koordinat opsional untuk marker peta di portal publik.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="camera-latitude" className="label-base">
              Latitude (opsional)
            </label>
            <input
              id="camera-latitude"
              name="latitude"
              type="number"
              step="0.000001"
              min={-90}
              max={90}
              inputMode="decimal"
              value={form.latitude}
              onChange={(event) => updateField("latitude", event.target.value)}
              placeholder="mis. -7.795580"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.latitude)}
              aria-describedby={fieldErrors.latitude ? "camera-latitude-error" : undefined}
              className={inputClass(fieldErrors.latitude)}
            />
            {fieldErrors.latitude ? (
              <p id="camera-latitude-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.latitude}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="camera-longitude" className="label-base">
              Longitude (opsional)
            </label>
            <input
              id="camera-longitude"
              name="longitude"
              type="number"
              step="0.000001"
              min={-180}
              max={180}
              inputMode="decimal"
              value={form.longitude}
              onChange={(event) => updateField("longitude", event.target.value)}
              placeholder="mis. 110.369490"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.longitude)}
              aria-describedby={fieldErrors.longitude ? "camera-longitude-error" : undefined}
              className={inputClass(fieldErrors.longitude)}
            />
            {fieldErrors.longitude ? (
              <p id="camera-longitude-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.longitude}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            <label
              htmlFor="camera-is-public"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-slate-300"
            >
              <input
                id="camera-is-public"
                name="isPublic"
                type="checkbox"
                checked={form.isPublic}
                onChange={(event) => updateField("isPublic", event.target.checked)}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 bg-white accent-blue-600 focus:ring-blue-500/40"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">
                  Tampilkan di portal publik
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  Kamera publik dapat dilihat tanpa login bila berstatus aktif.
                </span>
              </span>
            </label>

            <label
              htmlFor="camera-is-active"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-slate-300"
            >
              <input
                id="camera-is-active"
                name="isActive"
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => updateField("isActive", event.target.checked)}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 bg-white accent-blue-600 focus:ring-blue-500/40"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">Aktifkan kamera</span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  Kamera nonaktif tidak ditampilkan ke publik dan stream tidak dibuka.
                </span>
              </span>
            </label>
          </div>
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Link href="/admin/cameras" className="btn-secondary">
          Batal
        </Link>
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting
            ? "Menyimpan..."
            : mode === "edit"
              ? "Simpan Perubahan"
              : "Tambah Kamera"}
        </button>
      </div>
    </form>
  );
}
