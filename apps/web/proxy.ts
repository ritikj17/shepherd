import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  DEMO_MODE,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from "@/lib/api/config";

import { demoCookie, validDemoCookie } from "@/lib/auth/demo-cookie";

const PUBLIC_PATHS = new Set(["/offline", "/presentation", "/contact-consent", "/verify", "/auth/confirm"]);

function isPublicAsset(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt"
  );
}

/**
 * Next.js 16 Proxy (formerly middleware).
 *
 * When Supabase is configured this refreshes the auth cookies and gates the
 * application routes. When it is not configured the app runs in a clearly
 * labelled demo mode and the proxy does not pretend to authenticate anyone.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let isAuthenticated = false;
  if (isSupabaseConfigured) {
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Refresh the session. Do not trust getSession() for authorization.
  const {
    data: { user },
  } = await supabase.auth.getUser();

    isAuthenticated = Boolean(user);
  } else if (DEMO_MODE) {
    isAuthenticated = validDemoCookie(request.cookies.get(demoCookie)?.value, process.env.DEMO_COOKIE_SECRET);
  }

  const { pathname, search } = request.nextUrl;
  const isAuthRoute = pathname === "/login" || pathname === "/signup";
  const isPublic =
    isAuthRoute ||
    PUBLIC_PATHS.has(pathname) ||
    isPublicAsset(pathname) ||
    pathname === "/" ||
    pathname.startsWith("/relay/");

  if (!isAuthenticated && !isPublic) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthenticated && isAuthRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on application routes only. Static assets and API paths are
     * excluded; the Core API is a separate origin in deployed environments.
     */
    "/((?!api|_next/static|_next/image|icons|manifest.webmanifest|sw.js|favicon.ico).*)",
  ],
};
