import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icon";
import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions/auth";
import { MfaEnrol, MfaChallenge } from "./MfaForms";

export const metadata: Metadata = { title: "Two-step sign-in" };
export const dynamic = "force-dynamic";

export default async function MfaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!isSupabaseConfigured) redirect("/login");
  const { next } = await searchParams;
  const safeNext = next === "/reset-password" ? next : "";

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect(safeNext || "/");

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const hasFactor = (factors?.totp ?? []).some((f) => f.status === "verified");

  return (
    <div className="flex min-h-screen items-center justify-center bg-background-soft p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-8 journey-card-shadow">
        <Logo size="text-2xl" href={null} />
        <h1 className="mt-6 flex items-center gap-2 text-2xl font-black text-on-surface">
          <Icon name="shield_lock" size={28} />
          {hasFactor ? "Enter your code" : "Set up two-step sign-in"}
        </h1>
        <p className="mt-2 text-on-surface-variant">
          {hasFactor
            ? "Open your authenticator app and type the 6-digit code for PossAbilities Onboarding."
            : "This site holds personal information, so everyone signs in with a password and a code from an authenticator app on their phone. It only takes a minute."}
        </p>

        <div className="mt-6">
          {hasFactor ? <MfaChallenge next={safeNext} /> : <MfaEnrol next={safeNext} />}
        </div>

        <div className="mt-8 flex items-center justify-between text-sm text-on-surface-variant">
          <span>Signed in as {user.email}</span>
          <form action={signOut}>
            <button type="submit" className="font-bold text-secondary hover:underline">
              Sign out
            </button>
          </form>
        </div>
        {hasFactor && (
          <p className="mt-4 text-xs text-on-surface-variant">
            Lost your phone or changed apps? Ask an admin to reset your two-step sign-in, then
            you can set it up again.
          </p>
        )}
      </div>
    </div>
  );
}
