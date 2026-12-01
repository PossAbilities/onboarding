"use server";

import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Compulsory two-factor sign-in with an authenticator app (TOTP).
 * Everyone — starters and admins — must enrol once, then enter a 6-digit code
 * each time they sign in. Until they do, their session stays at "aal1" and the
 * proxy, the page guards and the database (migration 0014) all refuse access.
 */

export type MfaState = { error?: string } | undefined;

const CODE_RE = /^\d{6}$/;
const ALLOWED_NEXT = new Set(["/reset-password"]);

function cleanCode(raw: FormDataEntryValue | null): string {
  return String(raw ?? "").replace(/\s+/g, "");
}

async function landingFor(next: string | null): Promise<string> {
  if (next && ALLOWED_NEXT.has(next)) return next;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/login";
  const { data } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  return data?.is_admin ? "/admin" : "/home";
}

async function verifiedTotpFactors() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  return { supabase, factors: data?.totp ?? [], all: data?.all ?? [] };
}

/** Step 1 of setup: create a new authenticator factor and return its QR code. */
export async function startTotpEnrolment(): Promise<
  { ok: true; factorId: string; qr: string; secret: string } | { ok: false; error: string }
> {
  if (!isSupabaseConfigured) return { ok: false, error: "Not available in demo mode." };
  const { supabase, factors, all } = await verifiedTotpFactors();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };

  // Someone who already has an authenticator must prove it, not add another.
  if (factors.some((f) => f.status === "verified")) {
    return { ok: false, error: "Two-factor is already set up. Enter your code instead." };
  }
  // Clear out half-finished attempts so a fresh QR code can be issued.
  for (const f of all) {
    if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "PossAbilities Onboarding",
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return { ok: false, error: error?.message ?? "Couldn't start setup." };
  return { ok: true, factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Step 2 of setup: confirm the first code from the app. */
export async function confirmTotpEnrolment(
  _prev: MfaState,
  formData: FormData,
): Promise<MfaState> {
  const factorId = String(formData.get("factorId") ?? "");
  const code = cleanCode(formData.get("code"));
  const next = String(formData.get("next") ?? "") || null;
  if (!CODE_RE.test(code)) return { error: "Enter the 6-digit code from your app." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: "That code didn't match. Check the time on your phone and try again." };
  redirect(await landingFor(next));
}

/** Every sign-in after setup: check the code from the app. */
export async function verifyTotpCode(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const code = cleanCode(formData.get("code"));
  const next = String(formData.get("next") ?? "") || null;
  if (!CODE_RE.test(code)) return { error: "Enter the 6-digit code from your app." };

  const { supabase, factors } = await verifiedTotpFactors();
  const factor = factors.find((f) => f.status === "verified");
  if (!factor) return { error: "Two-factor isn't set up yet. Reload the page to set it up." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: "That code didn't match. Wait for a new code and try again." };
  redirect(await landingFor(next));
}
