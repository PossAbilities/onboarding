import type { Metadata } from "next";
import { Logo } from "@/components/ui/Logo";
import { requireProfile } from "@/lib/auth";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  // Two-step code required first (requireProfile sends aal1 sessions to /mfa).
  const profile = await requireProfile();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-soft p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-8 journey-card-shadow">
        <Logo size="text-2xl" href={null} />
        <h1 className="mt-6 text-2xl font-black text-on-surface">Choose a new password</h1>
        <p className="mt-2 text-on-surface-variant">For {profile.email}</p>
        <div className="mt-6">
          <ResetForm />
        </div>
      </div>
    </div>
  );
}
