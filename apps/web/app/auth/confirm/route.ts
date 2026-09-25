import { NextRequest, NextResponse } from "next/server";
import { getServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const client = await getServerSupabaseClient();
  if (code && client) {
    const {error} = await client.auth.exchangeCodeForSession(code);
    if (!error) {
      const next = request.nextUrl.searchParams.get("flow") === "recovery" ? "/reset-password" : "/dashboard";
      return NextResponse.redirect(new URL(next, request.url));
    }
  }
  return new NextResponse("This sign-in link is unavailable or has expired. Return to the login page to request another email.", {
    status: 400, headers: {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"},
  });
}
