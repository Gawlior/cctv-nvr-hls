import { NextResponse, type NextRequest } from "next/server";
import { corsHeaders, parseAllowedOrigins, preflightHeaders } from "@/lib/cors";

/**
 * CORS untuk endpoint publik (`/api/public/*`) agar frontend lintas-origin
 * (mis. CodeIgniter PHP) bisa memuat HLS/API. Edge runtime: hanya helper murni.
 */
export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  const allowed = parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);

  if (req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: preflightHeaders(origin, allowed) });
  }

  const res = NextResponse.next();
  for (const [key, value] of Object.entries(corsHeaders(origin, allowed))) {
    res.headers.set(key, value);
  }
  return res;
}

export const config = {
  matcher: ["/api/public/:path*"],
};
