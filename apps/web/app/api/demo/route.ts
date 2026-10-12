import { NextRequest, NextResponse } from "next/server";
import { DEMO_MODE } from "@/lib/api/config";
import { demoCookie, demoLifetime, issueDemoCookie } from "@/lib/auth/demo-cookie";

function session(request: NextRequest, enabled: boolean) {
  const secret = process.env.DEMO_COOKIE_SECRET ?? "";
  if (!DEMO_MODE || secret.length < 32) return new Response(null, { status: 404 });
  const expectedOrigin = process.env.NEXT_PUBLIC_SITE_URL
    ? new URL(process.env.NEXT_PUBLIC_SITE_URL)
    : request.nextUrl;
  if (request.headers.get("origin") !== expectedOrigin.origin) return new Response(null, { status: 403 });
  const response = new NextResponse(null, { status: 204 });
  const expires = Math.floor(Date.now() / 1000) + demoLifetime;
  response.cookies.set(demoCookie, enabled ? issueDemoCookie(secret, expires) : "", {
    path: "/", httpOnly: true, secure: expectedOrigin.protocol === "https:",
    sameSite: "lax", maxAge: enabled ? demoLifetime : 0,
  });
  return response;
}
export function POST(request: NextRequest) { return session(request, true); }
export function DELETE(request: NextRequest) { return session(request, false); }
