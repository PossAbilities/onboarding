"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setRetentionMarkAction } from "@/app/actions/admin";

type Kind = "left" | "not_hired";
const LABEL: Record<Kind, string> = { left: "Left PossAbilities", not_hired: "Not hired" };
const MONTHS: Record<Kind, number> = { left: 12, not_hired: 6 };

function deleteOn(kind: Kind, on: string): string {
  const d = new Date(`${on}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + MONTHS[kind]);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Admin control for the data-retention rule: mark someone as left (deleted
 * 12 months later) or not hired (deleted 6 months later), or undo it.
 */
export function RetentionMark({
  userId,
  current,
}: {
  userId: string;
  current: { kind: Kind; on: string } | null;
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [kind, setKind] = useState<Kind>(current?.kind ?? "left");
  const [on, setOn] = useState(current?.on ?? today);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (k: Kind | null) =>
    startTransition(async () => {
      const res = await setRetentionMarkAction(userId, k, k ? on : undefined);
      setMessage(res.message);
      if (res.ok) router.refresh();
    });

  if (current) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-on-surface">
          <span className="font-bold">{LABEL[current.kind]}</span> on{" "}
          {new Date(`${current.on}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC" })}. Everything we
          hold about them will be deleted automatically on{" "}
          <span className="font-bold">{deleteOn(current.kind, current.on)}</span>.
        </p>
        {message && <p className="text-xs font-bold text-on-surface-variant">{message}</p>}
        <div>
          <button
            type="button"
            onClick={() => save(null)}
            disabled={pending}
            className="rounded-lg px-3 py-1.5 text-xs font-bold text-secondary hover:bg-surface-container disabled:opacity-40"
          >
            {pending ? "Saving…" : "Undo this"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap gap-4">
        {(Object.keys(LABEL) as Kind[]).map((k) => (
          <label key={k} className="flex items-center gap-2 font-bold text-on-surface">
            <input type="radio" name="retention-kind" checked={kind === k} onChange={() => setKind(k)} />
            {LABEL[k]}
          </label>
        ))}
      </div>
      <label className="flex max-w-xs flex-col gap-1 text-xs font-bold text-on-surface">
        {kind === "left" ? "Leaving date" : "Date decided"}
        <input
          type="date"
          value={on}
          max={today}
          onChange={(e) => setOn(e.target.value)}
          className="rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-normal"
        />
      </label>
      <p className="text-xs text-on-surface-variant">
        Their data will be deleted automatically on {on ? deleteOn(kind, on) : "—"} ({MONTHS[kind]} months later).
      </p>
      {message && <p className="text-xs font-bold text-on-surface-variant">{message}</p>}
      <div>
        <button
          type="button"
          onClick={() => save(kind)}
          disabled={pending || !on}
          className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-bold text-on-secondary disabled:opacity-40"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
