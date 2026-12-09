import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv } from "./env";

interface VerifiedEdgeTokenEntry {
  userId: string;
  expiresAt: number;
}

const EDGE_TOKEN_CACHE_TTL_MS = 30 * 1000;
const EDGE_TOKEN_CACHE_MAX = 500;

function getEdgeTokenCache(): Map<string, VerifiedEdgeTokenEntry> {
  const g = globalThis as typeof globalThis & {
    __ngVerifiedEdgeTokens?: Map<string, VerifiedEdgeTokenEntry>;
  };
  if (!g.__ngVerifiedEdgeTokens) {
    g.__ngVerifiedEdgeTokens = new Map();
  }
  return g.__ngVerifiedEdgeTokens;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { url, anonKey, isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const isReadMethod = request.method === "GET" || request.method === "HEAD";
  const cache = getEdgeTokenCache();
  let accessToken: string | null = null;
  let sessionExpiresAtMs = 0;
  let isAuthenticated = false;
  let checkedCache = false;

  if (isReadMethod) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    accessToken = session?.access_token ?? null;
    sessionExpiresAtMs = (session?.expires_at ?? 0) * 1000;

    if (accessToken && sessionExpiresAtMs - Date.now() > 60_000) {
      const cached = cache.get(accessToken);
      if (cached && cached.expiresAt > Date.now()) {
        isAuthenticated = true;
        checkedCache = true;
      } else if (cached) {
        cache.delete(accessToken);
      }
    }
  }

  if (!checkedCache) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);

    if (user && accessToken && sessionExpiresAtMs - Date.now() > 60_000) {
      if (cache.size >= EDGE_TOKEN_CACHE_MAX) {
        cache.clear();
      }
      cache.set(accessToken, {
        userId: user.id,
        expiresAt: Math.min(Date.now() + EDGE_TOKEN_CACHE_TTL_MS, sessionExpiresAtMs - 60_000),
      });
    }
  }

  const pathname = request.nextUrl.pathname;
  const isAuthRoute = pathname.startsWith("/login");
  const isApiHealth = pathname === "/api/health";

  if (!isAuthenticated && !isAuthRoute && !isApiHealth && pathname !== "/") {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthenticated && isAuthRoute) {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = "/dashboard";
    return NextResponse.redirect(dashUrl);
  }

  return supabaseResponse;
}
