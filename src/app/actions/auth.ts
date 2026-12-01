"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_COOKIE } from "@/lib/auth";

const COOKIE_OPTS = {
  httpOnly: true,
  // HTTPS-only in production. Browsers treat localhost as secure, so local dev still works.
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
};

/** DEMO MODE: sign in as the sample employee or admin with one click. */
export async function demoLogin(role: "employee" | "admin") {
  const store = await cookies();
  store.set(DEMO_COOKIE, role, COOKIE_OPTS);
  redirect(role === "admin" ? "/admin" : "/home");
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } else {
    const store = await cookies();
    store.delete(DEMO_COOKIE);
  }
  redirect("/login");
}

export type AuthFormState = { error?: string } | undefined;

/** Real sign-in (Supabase email + password). */
export async function signInWithPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // One generic message, so the form can't be used to find out who has an account.
  if (error) return { error: "That email and password don't match. Try again or reset your password." };

  // Password alone isn't enough: everyone goes on to the two-step code.
  redirect("/mfa");
}

/** New starter accepting an invite — sets their password & activates them. */
export async function acceptInvite(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordProblem(password, confirm);
  if (problem) return { error: problem };

  const supabase = await createSupabaseServerClient();
  // An invite link is for first-time setup only. Anyone who already has
  // two-step sign-in must use it (via /reset-password) to change a password,
  // so a leaked email link alone can't be used to take over an account.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if ((factors?.totp ?? []).some((f) => f.status === "verified")) {
    redirect("/mfa?next=/reset-password");
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    // Read with the server key: until two-step sign-in is done, the database
    // (migration 0014) won't show this user their own profile.
    // status/started_at aren't user-writable (migration 0013), so the server
    // sets them, and only once: when a pending invite is first accepted. Re-running
    // this action can't reset a completed starter or restart their start date.
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const admin = createSupabaseAdminClient();
    const { data: current } = await admin
      .from("profiles")
      .select("status, is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (current?.status === "invited") {
      // Admins are already active; only stamp the journey start for real starters.
      const patch: { status: string; started_at?: string } = { status: "active" };
      if (!current.is_admin) patch.started_at = new Date().toISOString();
      await admin
        .from("profiles")
        .update(patch)
        .eq("id", user.id)
        .eq("status", "invited");
    }
  }
  // Straight on to setting up two-step sign-in.
  redirect("/mfa");
}

const MIN_PASSWORD_LENGTH = 10;

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters. Three random words works well.`;
  if (password.length > 128) return "Password is too long.";
  if (password !== confirm) return "Passwords don't match.";
  return null;
}

/* ── Forgotten password ──────────────────────────────────────────────────── */

// Simple in-memory throttle so the form can't be used to flood someone's inbox.
const resetLog = new Map<string, number[]>();
function throttled(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (resetLog.get(key) ?? []).filter((t) => now - t < windowMs);
  hits.push(now);
  resetLog.set(key, hits);
  if (resetLog.size > 5000) resetLog.clear();
  return hits.length > max;
}

export type ResetRequestState = { done?: boolean; error?: string } | undefined;

/** Email a password-reset link. Always answers the same way, whether or not the account exists. */
export async function requestPasswordReset(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return { error: "Enter a valid email address." };
  if (!isSupabaseConfigured) return { done: true };

  const { headers } = await import("next/headers");
  const h = await headers();
  const ip = (h.get("cf-connecting-ip") ?? h.get("x-forwarded-for") ?? "").split(",")[0].trim();
  if (throttled(`e:${email}`, 2, 15 * 60_000) || (ip && throttled(`i:${ip}`, 10, 15 * 60_000))) {
    return { done: true };
  }

  const { sendPasswordResetEmail } = await import("@/lib/invites");
  await sendPasswordResetEmail(email); // errors are logged, never shown
  return { done: true };
}

/** Set a new password. Only reachable after the two-step code (see proxy + requireProfile). */
export async function setNewPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { requireProfile } = await import("@/lib/auth");
  await requireProfile();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const problem = passwordProblem(password, confirm);
  if (problem) return { error: problem };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  // Sign out every other device that was using the old password.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/?password=updated");
}
