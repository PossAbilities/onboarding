import { cache } from "react";
import { readRetentionMark } from "./retention";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./config";
import { createSupabaseServerClient } from "./supabase/server";
import { DEMO_ADMIN, DEMO_USER } from "./seed";
import type { Profile } from "./types";

export const DEMO_COOKIE = "poss_demo_role";

/**
 * Resolve the currently signed-in profile, or null. Works in both modes:
 *  - Demo: a cookie records whether the demo employee or admin is "signed in".
 *  - Supabase: reads the auth session and the matching `profiles` row.
 *
 * Memoised per request with React's cache(), so a layout and its page share
 * one auth round trip and one profile query instead of repeating them.
 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  if (!isSupabaseConfigured) {
    const store = await cookies();
    const role = store.get(DEMO_COOKIE)?.value;
    if (role === "admin") return DEMO_ADMIN;
    if (role === "employee") {
      const { demoState } = await import("./demo-store");
      const avatar = demoState().employeeAvatarUrl;
      return avatar ? { ...DEMO_USER, avatarUrl: avatar } : DEMO_USER;
    }
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!data) {
    // Authenticated but no profile row yet — return a minimal profile.
    return {
      id: user.id,
      fullName: (user.user_metadata?.full_name as string) ?? user.email ?? "New Starter",
      email: user.email ?? "",
      roleTag: (user.user_metadata?.role_tag as string) ?? "New Starter",
      department: null,
      managerId: null,
      avatarUrl: null,
      isAdmin: false,
      journeyPoints: 0,
      status: "active",
      startedAt: null,
      lastActivityAt: null,
      invitedBy: null,
    };
  }

  return mapProfileRow(data);
});

/**
 * Two-factor gate. Everyone must have passed an authenticator-app check
 * (assurance level "aal2") before they can see or change anything. The level
 * comes from the access token's signed claims, verified by getClaims(), so it
 * can't be faked by editing a cookie. The database enforces the same rule
 * (migration 0014), so this is the second of two locks, not the only one.
 * Memoised per request, like getCurrentProfile.
 */
export const getAssuranceLevel = cache(async (): Promise<"aal1" | "aal2" | null> => {
  if (!isSupabaseConfigured) return "aal2"; // demo mode has no real accounts
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  return data.claims.aal === "aal2" ? "aal2" : "aal1";
});

export async function requireProfile(): Promise<Profile> {
  const aal = await getAssuranceLevel();
  if (aal === null) redirect("/login");
  if (aal !== "aal2") redirect("/mfa");
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (!profile.isAdmin) redirect("/journey");
  return profile;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapProfileRow(row: any): Profile {
  return {
    id: row.id,
    fullName: row.full_name ?? "",
    email: row.email ?? "",
    roleTag: row.role_tag ?? "New Starter",
    department: row.department ?? null,
    managerId: row.manager_id ?? null,
    avatarUrl: row.avatar_url ?? null,
    isAdmin: row.is_admin ?? false,
    journeyPoints: row.journey_points ?? 0,
    status: row.status ?? "active",
    startedAt: row.started_at ?? null,
    lastActivityAt: row.last_activity_at ?? null,
    invitedBy: row.invited_by ?? null,
    retention: readRetentionMark(row.metadata),
  };
}
