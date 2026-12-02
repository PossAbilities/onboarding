"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteStarterAction } from "@/app/actions/admin";
import { Icon } from "@/components/ui/Icon";

/** Admin button: permanently delete a starter. Typing their name confirms it. */
export function DeleteStarter({
  userId,
  name,
  goTo,
}: {
  userId: string;
  name: string;
  /** Where to go after deleting (e.g. back to the list from their page). */
  goTo?: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const matches = typed.trim().toLowerCase() === name.trim().toLowerCase();

  const run = () =>
    startTransition(async () => {
      const res = await deleteStarterAction(userId);
      if (!res.ok) return setMessage(res.message);
      if (goTo) router.push(goTo);
      else router.refresh();
    });

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
        aria-label={`Delete ${name}`}
      >
        <Icon name="delete" size={18} /> Delete
      </button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-2 rounded-lg border-2 border-error/40 bg-error-container/40 p-3 text-sm">
      <p className="font-bold text-on-surface">
        Delete {name} permanently?
      </p>
      <p className="text-xs text-on-surface-variant">
        This removes their account, onboarding progress, references, signatures and photo. It can&rsquo;t be undone.
      </p>
      <label className="flex flex-col gap-1 text-xs font-bold text-on-surface">
        Type their name to confirm
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={name}
          className="rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-normal"
        />
      </label>
      {message && <p className="text-xs font-bold text-error">{message}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={run}
          disabled={!matches || pending}
          className="rounded-lg bg-error px-3 py-1.5 text-xs font-bold text-on-error disabled:opacity-40"
        >
          {pending ? "Deleting…" : "Delete permanently"}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setTyped("");
            setMessage(null);
          }}
          className="rounded-lg px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
