"use client";

import { useState, useTransition } from "react";
import { resetTwoFactorAction } from "@/app/actions/admin";
import { Icon } from "@/components/ui/Icon";

/** Admin button: remove a person's authenticator so they can set it up again. */
export function ResetTwoFactor({ userId, name }: { userId: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const res = await resetTwoFactorAction(userId);
      setMessage(res.message);
      setConfirming(false);
    });

  if (message) return <span className="text-xs font-bold text-on-surface-variant">{message}</span>;
  if (confirming) {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="text-xs text-on-surface">Reset {name}&rsquo;s two-step sign-in?</span>
        <button type="button" onClick={run} disabled={pending} className="rounded-lg bg-error-container px-3 py-1.5 text-xs font-bold text-on-error-container">
          {pending ? "Resetting…" : "Confirm"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="rounded-lg px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container">
          Cancel
        </button>
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container hover:text-secondary"
      aria-label={`Reset two-step sign-in for ${name}`}
    >
      <Icon name="phonelink_lock" size={18} /> Reset 2FA
    </button>
  );
}
