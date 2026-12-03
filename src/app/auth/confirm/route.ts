import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/config";

/**
 * Handles Supabase email links (invite, magic link, recovery). Exchanges the
 * code / token for a session, then sends the user on to set their password.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Not request.nextUrl.origin: behind the server's proxy that is the container's
  // own address (https://localhost:3000), which sent invitees to a dead page.
  const origin = siteUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  // Only ever send people on to our own pages (blocks "@evil.com"-style tricks).
  const ALLOWED_NEXT = ["/accept-invite", "/reset-password"];
  const requested = searchParams.get("next") ?? "/accept-invite";
  const next = ALLOWED_NEXT.includes(requested) ? requested : "/accept-invite";

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      type: type as any,
      token_hash: tokenHash,
    });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=link_invalid`);
}
