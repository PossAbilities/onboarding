"use client";

import { useActionState } from "react";
import { requestPasswordReset, type ResetRequestState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ResetRequestState, FormData>(
    requestPasswordReset,
    undefined,
  );
  if (state?.done) {
    return (
      <p role="status" className="rounded-lg bg-surface-container p-4 text-sm text-on-surface">
        If that email has an account, a reset link is on its way. Check your inbox (and junk
        folder) in the next few minutes.
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-on-surface">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-4 py-3 text-on-surface"
        />
      </label>
      {state?.error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-error">
          <Icon name="error" size={18} /> {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
