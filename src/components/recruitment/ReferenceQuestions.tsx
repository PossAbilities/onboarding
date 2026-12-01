"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { answerReferenceQuestionsAction } from "@/app/actions/recruitment";
import { Icon } from "@/components/ui/Icon";

function YesNo({ value, onChange, name }: { value: boolean | null; onChange: (v: boolean) => void; name: string }) {
  return (
    <div className="mt-2 flex gap-2" role="radiogroup" aria-label={name}>
      {[true, false].map((v) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-xl border-2 px-5 py-2 text-sm font-bold ${
            value === v ? "border-secondary bg-secondary text-on-secondary" : "border-outline-variant text-on-surface"
          }`}
        >
          {v ? "Yes" : "No"}
        </button>
      ))}
    </div>
  );
}

/** The two questions HR needs answered before references are requested. */
export function ReferenceQuestions({
  workedInCare,
  workedWithVulnerable,
}: {
  workedInCare: boolean | null;
  workedWithVulnerable: boolean | null;
}) {
  const router = useRouter();
  const [care, setCare] = useState(workedInCare);
  const [vuln, setVuln] = useState(workedWithVulnerable);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = (c: boolean | null, v: boolean | null) => {
    if (c === null || v === null) return;
    startTransition(async () => {
      const res = await answerReferenceQuestionsAction({ workedInCare: c, workedWithVulnerable: v });
      setMsg(res.ok ? "Saved" : res.message);
      router.refresh();
    });
  };
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="font-bold text-on-surface">
          Have you ever worked in health &amp; social care or education?
        </p>
        <YesNo name="Worked in health and social care or education" value={care} onChange={(x) => { setCare(x); save(x, vuln); }} />
        {care && (
          <p className="mt-2 text-sm text-on-surface-variant">
            Thanks. Please add a reference below for each of those employers.
          </p>
        )}
      </div>
      <div>
        <p className="font-bold text-on-surface">Have you ever worked with vulnerable adults or vulnerable people before?</p>
        <YesNo name="Worked with vulnerable adults or people" value={vuln} onChange={(x) => { setVuln(x); save(care, x); }} />
      </div>
      {(pending || msg) && (
        <p className="flex items-center gap-1 text-sm font-bold text-on-surface-variant">
          <Icon name={pending ? "hourglass_top" : "check_circle"} size={16} /> {pending ? "Saving…" : msg}
        </p>
      )}
    </div>
  );
}
