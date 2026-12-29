"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, PlugZap, Save, X, XCircle } from "lucide-react";
import { ApiClientError, errorMessage, postJson, putJson } from "@/lib/api-client";
import type { NvrAdmin, NvrInput } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/operator/Alert";
import { Modal } from "@/components/operator/Modal";
import {
  NVR_BRAND_OPTIONS,
  normalizeNvrBrand,
  testNvrConnection,
  type NvrBrand,
  type NvrTestResult,
} from "./nvr-test";

interface NvrFormValues {
  name: string;
  host: string;
  port: string;
  brand: NvrBrand;
  username: string;
  password: string;
}

type FieldErrors = Partial<Record<keyof NvrFormValues, string>>;

function emptyValues(): NvrFormValues {
  return { name: "", host: "", port: "554", brand: "generic", username: "", password: "" };
}

function validateNvrForm(values: NvrFormValues, isEdit: boolean): FieldErrors {
  const errors: FieldErrors = {};

  const name = values.name.trim();
  if (!name) errors.name = "Nama NVR wajib diisi.";
  else if (name.length < 2) errors.name = "Nama minimal 2 karakter.";

  if (!values.host.trim()) errors.host = "Host / IP wajib diisi.";

  const portText = values.port.trim();
  const port = Number(portText);
  if (!portText || !Number.isInteger(port) || port < 1 || port > 65535) {
    errors.port = "Port harus bilangan bulat 1–65535.";
  }

  if (!values.username.trim()) errors.username = "Username wajib diisi.";

  if (!isEdit && values.password.length === 0) {
    errors.password = "Password wajib diisi saat menambah NVR.";
  }

  return errors;
}

export interface NvrFormModalProps {
  open: boolean;
  /** null = create mode */
  nvr: NvrAdmin | null;
  onClose: () => void;
  onSaved: (mode: "create" | "edit") => void;
}

export function NvrFormModal({ open, nvr, onClose, onSaved }: NvrFormModalProps) {
  const router = useRouter();
  const [values, setValues] = useState<NvrFormValues>(emptyValues);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<NvrTestResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [testing, setTesting] = useState(false);

  const isEdit = Boolean(nvr);

  useEffect(() => {
    if (!open) return;
    if (nvr) {
      setValues({
        name: nvr.name,
        host: nvr.host,
        port: String(nvr.port),
        brand: normalizeNvrBrand(nvr.brand),
        username: nvr.username,
        password: "",
      });
    } else {
      setValues(emptyValues());
    }
    setShowPassword(false);
    setFieldErrors({});
    setFormError(null);
    setTestResult(null);
    setSubmitting(false);
    setTesting(false);
  }, [open, nvr]);

  function updateField<K extends keyof NvrFormValues>(key: K, value: NvrFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function handleTest() {
    setTestResult(null);
    const errors: FieldErrors = {};
    if (!values.host.trim()) errors.host = "Host / IP wajib diisi.";
    const portText = values.port.trim();
    const port = Number(portText);
    if (!portText || !Number.isInteger(port) || port < 1 || port > 65535) {
      errors.port = "Port harus bilangan bulat 1–65535.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setTestResult({
        reachable: false,
        authenticated: false,
        statusCode: null,
        statusText: "",
        latencyMs: null,
        sampleUrlMasked: null,
        message: "Lengkapi host dan port yang valid sebelum menguji koneksi.",
      });
      return;
    }

    setTesting(true);
    try {
      const result = await testNvrConnection({
        host: values.host.trim(),
        port,
        brand: values.brand,
        username: values.username.trim(),
        password: values.password,
        channel: 1,
        streamType: "sub",
        nvrId: nvr?.id,
      });
      setTestResult(result);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setTestResult({
        reachable: false,
        authenticated: false,
        statusCode: null,
        statusText: "",
        latencyMs: null,
        sampleUrlMasked: null,
        message: errorMessage(err),
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const errors = validateNvrForm(values, isEdit);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Periksa kembali isian formulir yang ditandai.");
      return;
    }

    const payload: NvrInput = {
      name: values.name.trim(),
      host: values.host.trim(),
      port: Number(values.port),
      brand: values.brand,
      username: values.username.trim(),
    };
    if (values.password) payload.password = values.password;

    setSubmitting(true);
    try {
      if (nvr) {
        await putJson<NvrAdmin>(`/api/nvrs/${encodeURIComponent(nvr.id)}`, payload);
      } else {
        await postJson<NvrAdmin>("/api/nvrs", payload);
      }
      onSaved(nvr ? "edit" : "create");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setSubmitting(false);
      if (err instanceof ApiClientError && err.status === 409) {
        setFormError(`Konflik: ${err.message || "Data NVR sudah terdaftar."}`);
      } else {
        setFormError(errorMessage(err));
      }
    }
  }

  const inputClass = (error?: string) =>
    cn(
      "input-base",
      error ? "border-red-500/60 focus:border-red-500/70 focus:ring-red-500/20" : "",
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit NVR" : "Tambah NVR"}
      description={
        isEdit
          ? "Perbarui konfigurasi NVR. Password hanya diubah jika diisi."
          : "Tambahkan perangkat NVR sumber stream. Kredensial password dienkripsi oleh backend."
      }
      size="lg"
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? (
          <Alert tone="error" title="Gagal menyimpan NVR">
            {formError}
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="nvr-name" className="label-base">
              Nama NVR <span className="text-red-400">*</span>
            </label>
            <input
              id="nvr-name"
              name="name"
              type="text"
              value={values.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="mis. NVR Kantor Pusat"
              autoComplete="off"
              maxLength={120}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "nvr-name-error" : undefined}
              className={inputClass(fieldErrors.name)}
            />
            {fieldErrors.name ? (
              <p id="nvr-name-error" className="mt-1.5 text-xs text-red-400">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="nvr-host" className="label-base">
              Host / IP <span className="text-red-400">*</span>
            </label>
            <input
              id="nvr-host"
              name="host"
              type="text"
              value={values.host}
              onChange={(event) => updateField("host", event.target.value)}
              placeholder="mis. 192.168.1.100"
              autoComplete="off"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.host)}
              aria-describedby={fieldErrors.host ? "nvr-host-error" : undefined}
              className={cn(inputClass(fieldErrors.host), "font-mono text-xs")}
            />
            {fieldErrors.host ? (
              <p id="nvr-host-error" className="mt-1.5 text-xs text-red-400">
                {fieldErrors.host}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="nvr-port" className="label-base">
              Port <span className="text-red-400">*</span>
            </label>
            <input
              id="nvr-port"
              name="port"
              type="number"
              min={1}
              max={65535}
              step={1}
              inputMode="numeric"
              value={values.port}
              onChange={(event) => updateField("port", event.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.port)}
              aria-describedby={fieldErrors.port ? "nvr-port-error" : "nvr-port-help"}
              className={inputClass(fieldErrors.port)}
            />
            {fieldErrors.port ? (
              <p id="nvr-port-error" className="mt-1.5 text-xs text-red-400">
                {fieldErrors.port}
              </p>
            ) : (
              <p id="nvr-port-help" className="mt-1.5 text-xs text-slate-500">
                Port RTSP, default 554.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="nvr-brand" className="label-base">
              Merek
            </label>
            <select
              id="nvr-brand"
              name="brand"
              value={values.brand}
              onChange={(event) => updateField("brand", normalizeNvrBrand(event.target.value))}
              disabled={submitting}
              className="input-base"
            >
              {NVR_BRAND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="nvr-username" className="label-base">
              Username <span className="text-red-400">*</span>
            </label>
            <input
              id="nvr-username"
              name="username"
              type="text"
              value={values.username}
              onChange={(event) => updateField("username", event.target.value)}
              placeholder="mis. admin"
              autoComplete="off"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.username)}
              aria-describedby={fieldErrors.username ? "nvr-username-error" : undefined}
              className={inputClass(fieldErrors.username)}
            />
            {fieldErrors.username ? (
              <p id="nvr-username-error" className="mt-1.5 text-xs text-red-400">
                {fieldErrors.username}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="nvr-password" className="label-base">
              Password {isEdit ? "(opsional)" : <span className="text-red-400">*</span>}
            </label>
            <div className="relative">
              <input
                id="nvr-password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={values.password}
                onChange={(event) => updateField("password", event.target.value)}
                placeholder={isEdit ? "Kosongkan jika tidak diubah" : "Password akun NVR"}
                autoComplete="new-password"
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? "nvr-password-error" : "nvr-password-help"
                }
                className={cn(inputClass(fieldErrors.password), "pr-11")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p id="nvr-password-error" className="mt-1.5 text-xs text-red-400">
                {fieldErrors.password}
              </p>
            ) : (
              <p id="nvr-password-help" className="mt-1.5 text-xs text-slate-500">
                {isEdit
                  ? "Biarkan kosong jika password tidak diubah. Password tidak pernah ditampilkan kembali."
                  : "Password disimpan terenkripsi dan tidak akan ditampilkan kembali."}
              </p>
            )}
          </div>
        </div>

        {testResult ? (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "rounded-xl border p-3.5 text-sm",
              testResult.authenticated
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : testResult.reachable
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                  : "border-red-500/30 bg-red-500/10 text-red-200",
            )}
          >
            <div className="flex items-start gap-2.5">
              {testResult.authenticated ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <XCircle
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    testResult.reachable ? "text-amber-300" : "text-red-300",
                  )}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">
                  {testResult.authenticated
                    ? "Login RTSP berhasil"
                    : testResult.reachable
                      ? `NVR terjangkau, tetapi login RTSP gagal${testResult.statusCode ? ` (${testResult.statusCode})` : ""}`
                      : "NVR tidak terjangkau"}
                  {testResult.latencyMs !== null ? (
                    <span className="font-normal opacity-90"> · {testResult.latencyMs} ms</span>
                  ) : null}
                </p>
                <p className="break-words text-xs opacity-90">{testResult.message}</p>
                {testResult.sampleUrlMasked ? (
                  <p className="break-all text-xs">
                    <span className="opacity-70">Contoh URL: </span>
                    <code className="font-mono">{testResult.sampleUrlMasked}</code>
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setTestResult(null)}
                aria-label="Tutup hasil tes koneksi"
                className="rounded p-0.5 opacity-70 transition hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            className="btn-secondary sm:mr-auto"
            onClick={() => void handleTest()}
            disabled={testing || submitting}
          >
            {testing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <PlugZap className="h-4 w-4" aria-hidden="true" />
            )}
            {testing ? "Menguji..." : "Test Koneksi"}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Batal
          </button>
          <button type="submit" className="btn-primary" disabled={submitting || testing}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Tambah NVR"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
