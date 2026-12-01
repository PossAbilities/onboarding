import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-soft p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-8 journey-card-shadow">
        <Logo size="text-2xl" href={null} />
        <h1 className="mt-6 text-2xl font-black text-on-surface">Forgotten your password?</h1>
        <p className="mt-2 text-on-surface-variant">
          Enter your email and we&rsquo;ll send you a link to choose a new one. You&rsquo;ll
          also need the code from your authenticator app.
        </p>
        <div className="mt-6">
          <ForgotForm />
        </div>
        <p className="mt-6 text-center text-sm">
          <Link href="/login" className="font-bold text-secondary hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
