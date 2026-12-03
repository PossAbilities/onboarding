"use client";

import { useState, useTransition } from "react";
import { resendInviteAction } from "@/app/actions/admin";
import { Icon } from "@/components/ui/Icon";

/** Admin button: email a starter a fresh invite link. */
export function ResendInvite({ userId }: { userId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => setMessage((await resendInviteAction(userId)).message))
        }
        className="inline-flex items-center gap-1 rounded-lg border-2 border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container disabled:opacity-50"
      >
        <Icon name="forward_to_inbox" size={18} /> {pending ? "Sending…" : "Resend invite"}
      </button>
      {message && <span className="text-xs font-bold text-on-surface-variant">{message}</span>}
    </div>
  );
}
