"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Save } from "lucide-react";
import { ApiClientError, errorMessage, postJson, putJson } from "@/lib/api-client";
import type { Role, UserAdmin, UserInput } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/operator/Alert";
import { Modal } from "@/components/operator/Modal";

interface UserFormValues {
  name: string;
  email: string;
  password: string;
  role: Role;
}

type FieldErrors = Partial<Record<keyof UserFormValues, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emptyValues(): UserFormValues {
  return { name: "", email: "", password: "", role: "operator" };
}

function validateUserForm(values: UserFormValues, isEdit: boolean): FieldErrors {
  const errors: FieldErrors = {};

  if (values.name.trim().length > 120) {
    errors.name = "Nama maksimal 120 karakter.";
  }

  const email = values.email.trim();
  if (!email) errors.email = "Email wajib diisi.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Format email tidak valid.";

  if (!isEdit) {
    if (!values.password) errors.password = "Password wajib diisi.";
    else if (values.password.length < 8) errors.password = "Password minimal 8 karakter.";
    else if (values.password.length > 128) errors.password = "Password maksimal 128 karakter.";
  } else if (values.password.length > 0) {
    if (values.password.length < 8) {
      errors.password = "Password baru minimal 8 karakter (atau kosongkan jika tidak diubah).";
    } else if (values.password.length > 128) {
      errors.password = "Password maksimal 128 karakter.";
    }
  }

  if (values.role !== "admin" && values.role !== "operator") {
    errors.role = "Role tidak valid.";
  }

  return errors;
}

export interface UserFormModalProps {
  open: boolean;
  /** null = create mode */
  user: UserAdmin | null;
  onClose: () => void;
  onSaved: (mode: "create" | "edit") => void;
}

export function UserFormModal({ open, user, onClose, onSaved }: UserFormModalProps) {
  const router = useRouter();
  const [values, setValues] = useState<UserFormValues>(emptyValues);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isEdit = Boolean(user);

  useEffect(() => {
    if (!open) return;
    if (user) {
      setValues({
        name: user.name ?? "",
        email: user.email,
        password: "",
        role: user.role === "admin" ? "admin" : "operator",
      });
    } else {
      setValues(emptyValues());
    }
    setShowPassword(false);
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, user]);

  function updateField<K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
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

    const errors = validateUserForm(values, isEdit);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Periksa kembali isian formulir yang ditandai.");
      return;
    }

    const payload: UserInput = {
      email: values.email.trim(),
      name: values.name.trim() ? values.name.trim() : null,
      role: values.role,
    };
    if (values.password) payload.password = values.password;

    setSubmitting(true);
    try {
      if (user) {
        await putJson<UserAdmin>(`/api/users/${encodeURIComponent(user.id)}`, payload);
      } else {
        await postJson<UserAdmin>("/api/users", payload);
      }
      onSaved(user ? "edit" : "create");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (err instanceof ApiClientError && err.status === 403) {
        setSubmitting(false);
        setFormError(err.message || "Akses ditolak. Hanya admin yang dapat mengelola user.");
        return;
      }
      setSubmitting(false);
      if (err instanceof ApiClientError && err.status === 409) {
        setFormError(`Konflik: ${err.message || "Email sudah digunakan oleh user lain."}`);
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
      title={isEdit ? "Edit User" : "Tambah User"}
      description={
        isEdit
          ? "Perbarui data akun. Password hanya diubah jika diisi."
          : "Buat akun baru untuk mengakses panel operator."
      }
      size="md"
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? (
          <Alert tone="error" title="Gagal menyimpan user">
            {formError}
          </Alert>
        ) : null}

        <div>
          <label htmlFor="user-name" className="label-base">
            Nama (opsional)
          </label>
          <input
            id="user-name"
            name="name"
            type="text"
            value={values.name}
            onChange={(event) => updateField("name", event.target.value)}
            placeholder="mis. Budi Santoso"
            autoComplete="off"
            maxLength={120}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "user-name-error" : undefined}
            className={inputClass(fieldErrors.name)}
          />
          {fieldErrors.name ? (
            <p id="user-name-error" className="mt-1.5 text-xs text-red-400">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="user-email" className="label-base">
            Email <span className="text-red-400">*</span>
          </label>
          <input
            id="user-email"
            name="email"
            type="email"
            value={values.email}
            onChange={(event) => updateField("email", event.target.value)}
            placeholder="operator@example.com"
            autoComplete="off"
            spellCheck={false}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "user-email-error" : undefined}
            className={inputClass(fieldErrors.email)}
          />
          {fieldErrors.email ? (
            <p id="user-email-error" className="mt-1.5 text-xs text-red-400">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="user-password" className="label-base">
            Password {isEdit ? "(opsional)" : <span className="text-red-400">*</span>}
          </label>
          <div className="relative">
            <input
              id="user-password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={values.password}
              onChange={(event) => updateField("password", event.target.value)}
              placeholder={isEdit ? "Kosongkan jika tidak diubah" : "Minimal 8 karakter"}
              autoComplete="new-password"
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? "user-password-error" : "user-password-help"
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
            <p id="user-password-error" className="mt-1.5 text-xs text-red-400">
              {fieldErrors.password}
            </p>
          ) : (
            <p id="user-password-help" className="mt-1.5 text-xs text-slate-500">
              {isEdit
                ? "Biarkan kosong jika tidak ingin mengubah password. Minimal 8 karakter."
                : "Minimal 8 karakter."}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="user-role" className="label-base">
            Role
          </label>
          <select
            id="user-role"
            name="role"
            value={values.role}
            onChange={(event) =>
              updateField("role", event.target.value === "admin" ? "admin" : "operator")
            }
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.role)}
            aria-describedby={fieldErrors.role ? "user-role-error" : "user-role-help"}
            className={inputClass(fieldErrors.role)}
          >
            <option value="operator">Operator — kelola kamera &amp; NVR</option>
            <option value="admin">Admin — akses penuh termasuk user &amp; log akses</option>
          </select>
          {fieldErrors.role ? (
            <p id="user-role-error" className="mt-1.5 text-xs text-red-400">
              {fieldErrors.role}
            </p>
          ) : (
            <p id="user-role-help" className="mt-1.5 text-xs text-slate-500">
              Admin dapat mengelola user dan melihat log akses.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Batal
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Tambah User"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
