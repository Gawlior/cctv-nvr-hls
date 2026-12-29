import { NextRequest } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { logAccess } from "@/server/audit/log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession(req);
    const res = ok({ success: true });
    clearSessionCookie(res);
    if (session) {
      await logAccess(req, session, "auth.logout", session.id);
    }
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
