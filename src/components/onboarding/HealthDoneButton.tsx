"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { confirmHealthDoneAction } from "@/app/actions/recruitment";

/** Candidate confirms they've completed the Occupational Health questionnaire. */
export function HealthDoneButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await confirmHealthDoneAction();
            setMsg(res.message);
            router.refresh();
          })
        }
        className="btn-3d inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 text-sm font-bold text-on-secondary"
      >
        <Icon name="task_alt" size={18} /> {pending ? "Saving…" : "I've completed it"}
      </button>
      {msg && <span className="text-xs font-bold">{msg}</span>}
    </div>
  );
}
