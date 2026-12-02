"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Chip } from "@/components/ui/Chip";
import {
  confirmStartAction,
  unconfirmStartAction,
  updateStepAction,
  deleteReferenceAction,
  markReferenceReceivedAction,
  resetOfferAction,
  sendReferenceAction,
  setCheckAction,
  updateCandidateDetailsAction,
} from "@/app/actions/recruitment";
import {
  CHECKLIST_HOW,
  REFERENCE_KIND_LABEL,
  STEP_CATALOGUE,
  activeSteps,
  formatDate,
  formatSalary,
  renderContract,
  type SalaryType,
  type StepKey,
  type StepProgress,
  type StepState,
  type CandidateRecord,
  type CandidateReference,
  type ChecklistItem,
} from "@/lib/recruitment";

type Msg = { ok: boolean; text: string } | null;

function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p
      className={`mt-3 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${
        msg.ok
          ? "bg-success-green/10 text-[#1b7a44]"
          : "bg-error-container text-on-error-container"
      }`}
    >
      <Icon name={msg.ok ? "check_circle" : "error"} size={18} /> {msg.text}
    </p>
  );
}

/* ───────────────────── Details, pay & contract ───────────────────── */

const input =
  "field-focus mt-1 w-full rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2 font-normal";
const label = "block text-sm font-bold text-on-surface";

export function CandidateDetailsForm({
  userId,
  record,
  person,
  templateHtml,
}: {
  userId: string;
  record: CandidateRecord;
  person: { fullName: string; department: string | null; roleTag: string };
  templateHtml: string;
}) {
  const router = useRouter();
  const [v, setV] = useState({
    address: record.address,
    jobTitle: record.jobTitle,
    salaryType: (record.salaryType || "") as SalaryType,
    salaryAmount: record.salaryAmount,
    contractHours: record.contractHours,
    startDate: record.startDate,
  });
  const [steps, setSteps] = useState<StepKey[]>(activeSteps(record));
  const [tailored, setTailored] = useState(!!record.contractHtml);
  const [contractHtml, setContractHtml] = useState(record.contractHtml ?? templateHtml);
  const [preview, setPreview] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, startTransition] = useTransition();
  const set = (k: keyof typeof v, val: string) => setV((x) => ({ ...x, [k]: val }));
  const toggleStep = (k: StepKey) =>
    setSteps((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));

  const save = () =>
    startTransition(async () => {
      const res = await updateCandidateDetailsAction(userId, {
        ...v,
        steps,
        contractHtml: tailored ? contractHtml : null,
      });
      setMsg({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });

  const draft: CandidateRecord = {
    ...record,
    ...v,
    contractHtml: tailored ? contractHtml : null,
  };

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Personal details</p>
      <label className={`${label} mt-2`}>
        Home address
        <textarea rows={3} className={input} value={v.address} onChange={(e) => set("address", e.target.value)} />
      </label>

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Role &amp; pay</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <label className={`${label} sm:col-span-2`}>
          Job role
          <input className={input} value={v.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} />
        </label>
        <label className={label}>
          Pay
          <select
            className={input}
            value={v.salaryType}
            onChange={(e) => set("salaryType", e.target.value)}
          >
            <option value="">Choose…</option>
            <option value="annual">Annual salary</option>
            <option value="hourly">Per hour (e.g. relief staff)</option>
          </select>
        </label>
        <label className={label}>
          {v.salaryType === "hourly" ? "Hourly rate (£)" : "Annual salary (£)"}
          <input
            className={input}
            inputMode="decimal"
            placeholder={v.salaryType === "hourly" ? "12.60" : "24500"}
            value={v.salaryAmount}
            onChange={(e) => set("salaryAmount", e.target.value)}
          />
        </label>
        <label className={label}>
          Contractual hours
          <input className={input} placeholder="37.5 hours per week" value={v.contractHours} onChange={(e) => set("contractHours", e.target.value)} />
        </label>
        <label className={label}>
          Expected start date
          <input type="date" className={input} value={v.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </label>
      </div>
      {v.salaryType && v.salaryAmount && (
        <p className="mt-1 text-xs text-on-surface-variant">Shows as: <strong>{formatSalary(draft)}</strong></p>
      )}

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Onboarding steps for this person</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {STEP_CATALOGUE.map((s) => (
          <label key={s.key} className="flex items-center gap-2 rounded-lg border border-outline-variant/60 px-3 py-2 text-sm font-bold text-on-surface">
            <input type="checkbox" className="h-5 w-5 accent-[#ec008c]" checked={steps.includes(s.key)} onChange={() => toggleStep(s.key)} />
            <Icon name={s.icon} size={18} className="text-secondary" /> {s.title}
          </label>
        ))}
      </div>

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Contract</p>
      <div className="mt-2 flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2 font-bold">
          <input type="radio" name={`contract-${userId}`} checked={!tailored} onChange={() => setTailored(false)} className="accent-[#ec008c]" />
          Generic contract (filled in with the details above)
        </label>
        <label className="flex items-center gap-2 font-bold">
          <input type="radio" name={`contract-${userId}`} checked={tailored} onChange={() => setTailored(true)} className="accent-[#ec008c]" />
          Tailored contract for this person
        </label>
      </div>
      {tailored && (
        <label className={`${label} mt-3`}>
          Tailored contract (HTML; merge tags like {"{{salary}}"} still work)
          <textarea rows={12} className={`${input} font-mono text-xs`} value={contractHtml} onChange={(e) => setContractHtml(e.target.value)} />
        </label>
      )}
      <button type="button" onClick={() => setPreview((p) => !p)} className="mt-2 block text-sm font-bold text-secondary hover:underline">
        {preview ? "Hide contract preview" : "Preview their contract"}
      </button>
      {preview && (
        <div
          className="letter mt-2 max-h-96 overflow-y-auto rounded-lg border border-outline-variant/60 bg-surface-container-low p-4 text-sm"
          dangerouslySetInnerHTML={{ __html: renderContract(templateHtml, { ...person, record: draft }) }}
        />
      )}
      {record.offerSignature && (
        <p className="mt-2 text-xs text-on-surface-variant">
          Already signed on {formatDate(record.offerSignature.signedAt)}. If you change the contract, use &ldquo;Ask them to re-sign&rdquo;.
        </p>
      )}

      <Notice msg={msg} />
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="btn-3d mt-4 inline-flex items-center gap-2 rounded-xl bg-secondary px-5 py-2.5 text-sm font-bold text-on-secondary"
      >
        <Icon name="save" size={18} /> {pending ? "Saving…" : "Save details"}
      </button>
    </div>
  );
}

/* ───────────────────────── Step tracker (admin) ───────────────────────── */

export function StepEditor({
  userId,
  step,
  title,
  icon,
  status,
  state,
  progress,
}: {
  userId: string;
  step: StepKey;
  title: string;
  icon: string;
  status: string;
  state: StepState;
  progress: StepProgress;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({
    sentAt: progress.sentAt ?? "",
    expectedAt: progress.expectedAt ?? "",
    completedAt: progress.completedAt ?? "",
    outcome: progress.outcome ?? "",
    note: progress.note ?? "",
  });
  const [notify, setNotify] = useState(true);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, startTransition] = useTransition();
  const set = (k: keyof typeof v, val: string) => setV((x) => ({ ...x, [k]: val }));
  const save = () =>
    startTransition(async () => {
      const res = await updateStepAction(userId, step, { ...v, outcome: v.outcome as StepProgress["outcome"] }, notify);
      setMsg({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  const hasOutcome = step === "dbs" || step === "health";
  const sentLabel =
    step === "dbs" ? "Sent off" : step === "health" ? "Questionnaire sent to them" : "Requested / started";
  const doneLabel =
    step === "dbs" ? "Back on" : step === "health" ? "Outcome received" : "Completed on";
  const tone = state === "done" ? "success" : state === "issue" ? "pink" : state === "action" ? "locked" : "neutral";

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Icon name={icon} className="text-secondary" size={22} />
        <div className="min-w-0 flex-[1_1_14rem]">
          <p className="font-bold text-on-surface">{title}</p>
          <p className="text-xs text-on-surface-variant">{status}</p>
        </div>
        <Chip tone={tone}>
          {state === "done" ? "Complete" : state === "issue" ? "Needs follow-up" : state === "action" ? "With candidate" : "In progress"}
        </Chip>
        <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg border-2 border-outline-variant px-3 py-1 text-xs font-bold text-on-surface">
          {open ? "Close" : "Update"}
        </button>
      </div>
      {open && (
        <div className="mt-3 rounded-lg bg-surface-container-low p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={label}>
              {sentLabel}
              <input type="date" className={input} value={v.sentAt} onChange={(e) => set("sentAt", e.target.value)} />
            </label>
            <label className={label}>
              Expected back
              <input type="date" className={input} value={v.expectedAt} onChange={(e) => set("expectedAt", e.target.value)} />
            </label>
            <label className={label}>
              {doneLabel}
              <input type="date" className={input} value={v.completedAt} onChange={(e) => set("completedAt", e.target.value)} />
            </label>
            {hasOutcome && (
              <label className={`${label} sm:col-span-3`}>
                Outcome
                <select className={input} value={v.outcome} onChange={(e) => set("outcome", e.target.value)}>
                  <option value="">Not back yet</option>
                  <option value="clear">Clear</option>
                  <option value="not_clear">Not clear: we&rsquo;ll talk to them</option>
                </select>
              </label>
            )}
            <label className={`${label} sm:col-span-3`}>
              Note for the candidate (optional, they&rsquo;ll see this)
              <textarea rows={2} className={input} value={v.note} onChange={(e) => set("note", e.target.value)} />
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm font-bold text-on-surface">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-5 w-5 accent-[#ec008c]" />
            Email them that there&rsquo;s an update (the email doesn&rsquo;t include the details)
          </label>
          <Notice msg={msg} />
          <button type="button" onClick={save} disabled={pending} className="btn-3d mt-3 inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 text-sm font-bold text-on-secondary">
            <Icon name="save" size={18} /> {pending ? "Saving…" : "Save update"}
          </button>
        </div>
      )}
    </li>
  );
}

export function StartDatePanel({
  userId,
  startDate,
  confirmedAt,
  allDone,
}: {
  userId: string;
  startDate: string;
  confirmedAt: string | null;
  allDone: boolean;
}) {
  const router = useRouter();
  const [date, setDate] = useState(startDate);
  const [notify, setNotify] = useState(true);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    startTransition(async () => {
      const res = await fn();
      setMsg({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  return (
    <div>
      {confirmedAt ? (
        <p className="text-sm text-on-surface">
          Confirmed on {formatDate(confirmedAt)}: starting <strong>{formatDate(startDate)}</strong>. The candidate sees their celebration.
        </p>
      ) : (
        <p className="text-sm text-on-surface-variant">
          {allDone
            ? "Every step is complete. Confirm their start date to tell them they're ready to go."
            : "Not every step is complete yet. You can still confirm a start date if you need to."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className={label}>
          Start date
          <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="button" disabled={pending} onClick={() => run(() => confirmStartAction(userId, date, notify))} className="btn-3d inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-bold text-on-secondary">
          <Icon name="celebration" size={18} /> {confirmedAt ? "Update start date" : "Confirm start date"}
        </button>
        {confirmedAt && (
          <button type="button" disabled={pending} onClick={() => run(() => unconfirmStartAction(userId))} className="text-sm font-bold text-secondary hover:underline">
            Unconfirm
          </button>
        )}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-bold text-on-surface">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-5 w-5 accent-[#ec008c]" />
        Email them the good news
      </label>
      <Notice msg={msg} />
    </div>
  );
}

/* ─────────────────────────── Checklist ─────────────────────────── */

export function AdminChecklist({
  userId,
  items,
  overridden,
}: {
  userId: string;
  items: ChecklistItem[];
  overridden: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = (key: ChecklistItem["key"], done: boolean | null) => {
    setBusy(key);
    startTransition(async () => {
      await setCheckAction(userId, key, done);
      setBusy(null);
      router.refresh();
    });
  };

  return (
    <ul className="divide-y divide-outline-variant/40">
      {items.map((c) => (
        <li
          key={c.key}
          className={`flex flex-wrap items-center gap-3 py-3 ${c.applicable ? "" : "opacity-60"}`}
        >
          <input
            type="checkbox"
            checked={c.done}
            disabled={pending && busy === c.key}
            onChange={(e) => toggle(c.key, e.target.checked)}
            className="h-6 w-6 accent-[#2ecc71]"
            aria-label={`Mark ${c.label} as ${c.done ? "not complete" : "complete"}`}
          />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-on-surface">
              {c.label}
              {!c.applicable && (
                <span className="ml-2 text-xs font-normal">
                  (not applicable)
                </span>
              )}
            </p>
            <p className="text-xs text-on-surface-variant">
              {CHECKLIST_HOW[c.key]}
            </p>
          </div>
          <div className="text-right text-xs text-on-surface-variant">
            <p className="font-bold text-on-surface">
              {c.done ? "Complete" : c.status}
            </p>
            {c.done && c.doneAt && (
              <p>
                {formatDate(c.doneAt)}
                {c.by ? ` · ${c.by}` : ""}
              </p>
            )}
            {overridden.includes(c.key) && (
              <button
                type="button"
                onClick={() => toggle(c.key, null)}
                className="font-bold text-secondary hover:underline"
              >
                Reset to automatic
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ─────────────────────────── References ─────────────────────────── */

export function AdminReferences({
  userId,
  references,
  linkBase,
}: {
  userId: string;
  references: CandidateReference[];
  linkBase: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    startTransition(async () => {
      const res = await fn();
      setMsg({ ok: res.ok, text: res.message });
      router.refresh();
    });

  if (references.length === 0) {
    return (
      <p className="text-sm text-on-surface-variant">
        No references provided yet.
      </p>
    );
  }

  return (
    <div>
      <ul className="flex flex-col gap-3">
        {references.map((r) => (
          <li
            key={r.id}
            className="rounded-lg border border-outline-variant/60 p-4"
          >
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-[1_1_14rem]">
                <p className="font-extrabold text-on-surface">
                  {r.refereeName}
                  {r.refereePosition && (
                    <span className="font-normal text-on-surface-variant">
                      {" "}
                      · {r.refereePosition}
                    </span>
                  )}
                </p>
                <p className="text-xs font-bold uppercase tracking-wide text-secondary">
                  {REFERENCE_KIND_LABEL[r.kind]}
                </p>
                <p className="mt-1 text-sm text-on-surface-variant">
                  {r.organisation && <>{r.organisation} · </>}
                  {r.refereeEmail}
                  {r.refereePhone && <> · {r.refereePhone}</>}
                </p>
                {r.kind === "personal" ? (
                  r.relationship && (
                    <p className="text-sm text-on-surface-variant">
                      {r.relationship}
                    </p>
                  )
                ) : (
                  <p className="text-sm text-on-surface-variant">
                    {r.candidateRole || "Role not given"} ·{" "}
                    {r.startMonth || "?"} to {r.endMonth || "present"}
                  </p>
                )}
                <p className="mt-1 text-xs text-on-surface-variant">
                  {r.requestedAt
                    ? `Requested ${formatDate(r.requestedAt)}`
                    : "Not sent yet"}
                  {r.reminderCount > 0 &&
                    ` · ${r.reminderCount} reminder${r.reminderCount === 1 ? "" : "s"} (last ${formatDate(r.lastSentAt)})`}
                  {r.receivedAt && ` · Returned ${formatDate(r.receivedAt)}`}
                </p>
                {r.lastError && (
                  <p className="mt-1 text-xs font-bold text-error">
                    Last send failed: {r.lastError}
                  </p>
                )}
              </div>
              <Chip
                tone={
                  r.status === "received"
                    ? "success"
                    : r.status === "requested"
                      ? "pink"
                      : "locked"
                }
              >
                {r.status === "received"
                  ? "Returned"
                  : r.status === "requested"
                    ? "Outstanding"
                    : "Not sent"}
              </Chip>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {r.status !== "received" && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => sendReferenceAction(r.id, userId))}
                  className="inline-flex items-center gap-1 rounded-lg bg-secondary px-3 py-1.5 text-xs font-bold text-on-secondary"
                >
                  <Icon name="send" size={16} />{" "}
                  {r.status === "draft" ? "Send request" : "Send reminder now"}
                </button>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(() =>
                    markReferenceReceivedAction(
                      r.id,
                      userId,
                      r.status !== "received",
                    ),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border-2 border-outline-variant px-3 py-1 text-xs font-bold text-on-surface"
              >
                <Icon
                  name={r.status === "received" ? "undo" : "mark_email_read"}
                  size={16}
                />
                {r.status === "received" ? "Mark outstanding" : "Mark received"}
              </button>
              {r.response && (
                <button
                  type="button"
                  onClick={() => setOpen(open === r.id ? null : r.id)}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-outline-variant px-3 py-1 text-xs font-bold text-on-surface"
                >
                  <Icon name="visibility" size={16} />{" "}
                  {open === r.id ? "Hide" : "View"} reference
                </button>
              )}
              {r.status !== "received" && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `${linkBase}/reference/${r.token}`,
                    );
                    setMsg({ ok: true, text: "Referee link copied." });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-outline-variant px-3 py-1 text-xs font-bold text-on-surface"
                >
                  <Icon name="link" size={16} /> Copy referee link
                </button>
              )}
              {r.status === "draft" && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => deleteReferenceAction(r.id, userId))}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold text-error hover:bg-error-container"
                >
                  <Icon name="delete" size={16} /> Remove
                </button>
              )}
            </div>

            {open === r.id && r.response && (
              <dl className="mt-3 grid gap-2 rounded-lg bg-surface-container-low p-3 text-sm">
                {Object.entries(r.response)
                  .filter(([k]) => k !== "confirm")
                  .map(([k, val]) => (
                    <div key={k}>
                      <dt className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                        {k.replace(/_/g, " ")}
                      </dt>
                      <dd className="whitespace-pre-wrap text-on-surface">
                        {val || "—"}
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
      <Notice msg={msg} />
    </div>
  );
}

export function ResetOfferButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (
          !confirm(
            "Ask the candidate to sign the offer letter again? Use this if their salary or hours changed.",
          )
        )
          return;
        startTransition(async () => {
          await resetOfferAction(userId);
          router.refresh();
        });
      }}
      className="text-xs font-bold text-secondary hover:underline"
    >
      Ask them to re-sign
    </button>
  );
}
