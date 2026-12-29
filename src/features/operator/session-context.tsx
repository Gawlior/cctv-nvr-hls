"use client";

import { createContext, useContext } from "react";
import type { SessionUser } from "@/lib/types";

export const AdminSessionContext = createContext<SessionUser | null>(null);

/** Session user for pages inside the guarded admin dashboard layout. */
export function useAdminSession(): SessionUser {
  const user = useContext(AdminSessionContext);
  if (!user) {
    throw new Error("useAdminSession harus dipakai di dalam AdminSessionContext");
  }
  return user;
}
