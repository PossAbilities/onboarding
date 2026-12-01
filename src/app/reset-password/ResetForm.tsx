"use client";

import { useActionState } from "react";
import { setNewPassword, type AuthFormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

const field =
  "field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-4 py-3 text-on-surface";

export function ResetForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(
    setNewPassword,
    undefined,
  );
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-on-surface">New password</span>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" placeholder="At least 10 characters" className={field} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-on-surface">Confirm new password</span>
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className={field} />
      </label>
      {state?.error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-error">
          <Icon name="error" size={18} /> {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
