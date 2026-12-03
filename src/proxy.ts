import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { JOURNEY_ENABLED, JOURNEY_PATHS } from "@/lib/features";

/**
 * Next 16 "Proxy" (formerly Middleware). Two jobs:
 *  1. Keep the Supabase auth session cookie fresh on every navigation.
 *  2. Optimistic route protection — bounce signed-out users away from the app
 *     and signed-in users away from /login. (Authorisation is still enforced
 *     server-side in each page via requireProfile / requireAdmin.)
 *
 * When Supabase isn't configured we fall back to the demo cookie.
 */
const PUBLIC_PATHS = [
  "/login",
  "/accept-invite",
  "/auth",
  "/api/cron",
  "/api/inbound",
  "/reference", // referees complete references without an account
  "/opengraph-image", // social share preview, fetched by link-preview crawlers
  "/forgot-password",
];

// Signed in but not yet through two-factor: only these are reachable.
const PRE_MFA_PATHS = ["/mfa", "/accept-invite", "/auth", "/api", "/reference"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const isConfigured = url.length > 0 && anon.length > 0;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  let response = NextResponse.next({ request });

  let isAuthed = false;
  let needsMfa = false;

  // No Supabase session cookie means nobody is signed in, so skip building a
  // client and checking with Supabase (keeps anonymous requests fast).
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (isConfigured && hasSessionCookie) {
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthed = !!user;
    if (user) {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      needsMfa = aal?.currentLevel !== "aal2";
    }
  } else if (!isConfigured) {
    isAuthed = !!request.cookies.get("poss_demo_role")?.value;
  }

  if (!isAuthed && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }
  if (isAuthed && needsMfa && !PRE_MFA_PATHS.some((p) => pathname.startsWith(p))) {
    const mfaUrl = new URL("/mfa", request.url);
    if (pathname === "/reset-password") mfaUrl.searchParams.set("next", "/reset-password");
    return redirectKeepingCookies(mfaUrl, response);
  }
  // Gamified journey switched off: its pages go to the onboarding dashboard.
  if (
    isAuthed &&
    !JOURNEY_ENABLED &&
    (pathname === "/onboarding" ||
      JOURNEY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
  ) {
    return redirectKeepingCookies(new URL("/home", request.url), response);
  }
  if (isAuthed && pathname === "/login") {
    return redirectKeepingCookies(new URL("/home", request.url), response);
  }

  return response;
}

/** Redirect without dropping any refreshed Supabase session cookies. */
function redirectKeepingCookies(url: URL, from: NextResponse) {
  const res = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

export const config = {
  // Run on everything except static assets and the Next internals.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)"],
};
