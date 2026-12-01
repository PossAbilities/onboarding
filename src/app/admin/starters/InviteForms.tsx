"use client";

import { useActionState } from "react";
import {
  bulkInviteAction,
  inviteStarterAction,
  type InviteState,
} from "@/app/actions/admin";
import { Icon } from "@/components/ui/Icon";
import { STEP_CATALOGUE } from "@/lib/recruitment";
import { JOURNEY_ENABLED } from "@/lib/features";

export interface ManagerOption {
  id: string;
  name: string;
  role: string;
}

function Notice({ state }: { state: InviteState }) {
  if (!state) return null;
  return (
    <p
      className={`mt-3 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${
        state.ok
          ? "bg-success-green/10 text-[#1b7a44]"
          : "bg-error-container text-on-error-container"
      }`}
    >
      <Icon name={state.ok ? "check_circle" : "error"} size={18} />
      {state.message}
    </p>
  );
}

export function InviteStarterForm({
  managers,
  roles,
  departments,
}: {
  managers: ManagerOption[];
  roles: string[];
  departments: string[];
}) {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    inviteStarterAction,
    undefined,
  );
  return (
    <form action={action} className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 journey-card-shadow">
      <h3 className="flex items-center gap-2 text-lg font-black text-on-surface">
        <Icon name="person_add" className="text-secondary" fill /> Set up a candidate
      </h3>
      <p className="mt-1 text-sm text-on-surface-variant">
        They&rsquo;ll get an email to set a password and two-step sign-in. Then
        they see their onboarding dashboard, starting with their contract to sign.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Full name
          <input
            name="fullName"
            required
            placeholder="Jamie Rivera"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Email
          <input
            name="email"
            type="email"
            required
            placeholder="j.rivera@possabilities.org.uk"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Job role
          <select
            name="roleTag"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          >
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Department
          <select
            name="department"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          >
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={`flex flex-col gap-1 text-sm font-bold text-on-surface sm:col-span-2 ${JOURNEY_ENABLED ? "" : "hidden"}`}>
          Assigned manager
          <select
            name="managerId"
            defaultValue=""
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          >
            <option value="">— No manager yet —</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.role}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-on-surface-variant">
            This sets their personalised &ldquo;Meet Your Manager&rdquo; mission.
          </span>
        </label>
      </div>

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
        Personal details
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface sm:col-span-2">
          Home address
          <textarea
            name="address"
            rows={3}
            placeholder={"12 Example Street\nRochdale\nOL16 1AA"}
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
      </div>

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
        Pay &amp; hours (for their contract)
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Pay
          <select
            name="salaryType"
            defaultValue=""
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          >
            <option value="">Choose…</option>
            <option value="annual">Annual salary</option>
            <option value="hourly">Per hour (e.g. relief staff)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Amount (£)
          <input
            name="salaryAmount"
            inputMode="decimal"
            placeholder="24500 or 12.60"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Contractual hours
          <input
            name="contractHours"
            placeholder="37.5 hours per week"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-on-surface">
          Expected start date
          <input
            name="startDate"
            type="date"
            className="field-focus rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-normal"
          />
        </label>
      </div>

      <p className="mt-5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
        Onboarding steps
      </p>
      <p className="mt-1 text-xs text-on-surface-variant">
        Tick what this person needs to do. You can change this later, and choose a tailored contract, on their page.
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {STEP_CATALOGUE.map((st) => (
          <label key={st.key} className="flex items-center gap-2 rounded-lg border border-outline-variant/60 px-3 py-2 text-sm font-bold text-on-surface">
            <input type="checkbox" name="steps" value={st.key} defaultChecked={st.defaultOn} className="h-5 w-5 accent-[#ec008c]" />
            <Icon name={st.icon} size={18} className="text-secondary" /> {st.title}
          </label>
        ))}
      </div>
      <Notice state={state} />
      <button
        type="submit"
        disabled={pending}
        className="btn-3d mt-4 inline-flex items-center gap-2 rounded-xl bg-secondary px-5 py-3 text-sm font-bold text-on-secondary"
      >
        <Icon name="send" size={18} /> {pending ? "Sending…" : "Set up & send log in details"}
      </button>
    </form>
  );
}

export function BulkImportForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(
    bulkInviteAction,
    undefined,
  );
  return (
    <form
      id="bulk"
      action={action}
      className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 journey-card-shadow"
    >
      <h3 className="flex items-center gap-2 text-lg font-black text-on-surface">
        <Icon name="upload_file" className="text-primary-container" fill /> Bulk import
      </h3>
      <p className="mt-1 text-sm text-on-surface-variant">
        Paste one starter per line as{" "}
        <code className="rounded bg-surface-container px-1 font-mono text-xs">
          Full Name, email, Role
        </code>
        . A header row is fine.
      </p>
      <textarea
        name="csv"
        rows={6}
        placeholder={"Jamie Rivera, j.rivera@possabilities.org.uk, Support Worker\nPriya Shah, p.shah@possabilities.org.uk, Manager"}
        className="field-focus mt-3 w-full rounded-lg border-2 border-outline-variant bg-surface-container-lowest px-3 py-2.5 font-mono text-sm"
      />
      <Notice state={state} />
      <button
        type="submit"
        disabled={pending}
        className="btn-3d-purple mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-container px-5 py-3 text-sm font-bold text-on-primary"
      >
        <Icon name="group_add" size={18} /> {pending ? "Importing…" : "Import & invite all"}
      </button>
    </form>
  );
}
