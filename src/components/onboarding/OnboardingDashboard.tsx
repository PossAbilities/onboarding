import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Chip } from "@/components/ui/Chip";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ButtonLink } from "@/components/ui/Button";
import { ContactEmail } from "@/components/ui/ContactEmail";
import { Confetti } from "@/components/recruitment/Confetti";
import { HealthDoneButton } from "./HealthDoneButton";
import { DocumentList } from "@/components/documents/DocumentList";
import type { DocListing } from "@/lib/documents";
import {
  formatDate,
  formatSalary,
  isWithinDays,
  type CandidateRecord,
  type StepView,
  type computeSteps,
} from "@/lib/recruitment";
import type { Profile } from "@/lib/types";

type Tracker = ReturnType<typeof computeSteps>;

const STATE_CHIP: Record<StepView["state"], { tone: "success" | "pink" | "teal" | "purple"; label: string }> = {
  done: { tone: "success", label: "Done" },
  action: { tone: "pink", label: "Your turn" },
  waiting: { tone: "teal", label: "In progress" },
  issue: { tone: "purple", label: "We'll be in touch" },
};

function StepAction({ step }: { step: StepView }) {
  if (step.key === "health" && step.state === "action") return <HealthDoneButton />;
  if (!step.href || !step.actionLabel) return null;
  return (
    <ButtonLink href={step.href} size="sm" variant={step.state === "action" ? "primary" : "outline"}>
      {step.actionLabel} <Icon name="arrow_forward" size={16} />
    </ButtonLink>
  );
}

function Timeline({ step }: { step: StepView }) {
  const points = step.timeline.filter((p) => p.date || p.done);
  if (!points.length) return null;
  return (
    <ol className="mt-3 flex flex-col gap-1.5 border-l-2 border-outline-variant/60 pl-4">
      {points.map((p, i) => (
        <li key={i} className="relative text-sm">
          <span
            className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 ${
              p.done ? "border-success-green bg-success-green" : p.future ? "border-secondary bg-surface-container-lowest" : "border-outline-variant bg-surface-container-lowest"
            }`}
          />
          <span className="font-bold text-on-surface">{p.label}</span>
          {p.date && (
            <span className="text-on-surface-variant">
              {" "}
              · {p.future ? "around " : ""}
              {formatDate(p.date)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function OnboardingDashboard({
  profile,
  record,
  tracker,
  hasRecord,
  documents = [],
}: {
  profile: Profile;
  record: CandidateRecord;
  tracker: Tracker;
  hasRecord: boolean;
  documents?: DocListing[];
}) {
  const first = profile.fullName.split(" ")[0] || "there";
  const latest = record.updates[0];
  const recent = record.updates.slice(1, 5);
  const started = !!record.startConfirmedAt;
  const isNew = latest && isWithinDays(latest.at, 7);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      {started && <Confetti />}

      <h1 className="text-3xl font-black text-on-surface md:text-4xl">Hi {first} 👋</h1>
      <p className="mt-2 text-on-surface-variant">
        This is your onboarding dashboard. Everything we need before your first day is here, and it&rsquo;s kept up
        to date, so there&rsquo;s no need to ring us to check.
      </p>

      {/* ── Start date celebration ─────────────────────────── */}
      {started && (
        <section className="mt-6 overflow-hidden rounded-2xl gradient-purple-pink p-6 text-on-primary journey-card-shadow md:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-primary-fixed">You&rsquo;re all set!</p>
          <h2 className="mt-2 text-3xl font-black md:text-4xl">You start on {formatDate(record.startDate)} 🎉</h2>
          <p className="mt-2 max-w-xl text-primary-fixed">
            All your checks are complete. We can&rsquo;t wait to welcome you to the Poss family. Your manager will be in
            touch with everything you need for your first day.
          </p>
        </section>
      )}

      {/* ── Latest update ─────────────────────────────────── */}
      {latest && (
        <section className="mt-6 rounded-2xl border-2 border-secondary/40 bg-surface-container-lowest p-5 journey-card-shadow">
          <div className="flex flex-wrap items-center gap-2">
            <Icon name="notifications_active" className="text-secondary" size={22} />
            <h2 className="font-black text-on-surface">Latest update</h2>
            {isNew && <Chip tone="pink">New</Chip>}
            <span className="ml-auto text-xs text-on-surface-variant">{formatDate(latest.at)}</span>
          </div>
          <p className="mt-2 text-lg font-extrabold text-on-surface">{latest.title}</p>
          <p className="mt-1 text-on-surface-variant">{latest.body}</p>
          {recent.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-bold text-secondary">Earlier updates</summary>
              <ul className="mt-2 flex flex-col gap-2">
                {recent.map((u) => (
                  <li key={u.id}>
                    <span className="font-bold text-on-surface">{u.title}</span>
                    <span className="text-on-surface-variant"> · {formatDate(u.at)}</span>
                    <p className="text-on-surface-variant">{u.body}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {!hasRecord && (
        <p className="mt-6 rounded-xl bg-tertiary-fixed/40 p-4 text-sm font-bold text-on-tertiary-fixed-variant">
          We&rsquo;re still setting up your onboarding. Check back soon.
        </p>
      )}

      {hasRecord && tracker.total > 0 && (
        <>
          {/* ── Progress + what's next ─────────────────────── */}
          <section className="mt-6 grid gap-4 md:grid-cols-5">
            <div className="rounded-2xl bg-surface-container-lowest p-5 journey-card-shadow md:col-span-2">
              <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">Your progress</p>
              <p className="mt-1 text-3xl font-black text-primary-container">
                {tracker.done} of {tracker.total}
              </p>
              <p className="text-sm text-on-surface-variant">steps complete</p>
              <ProgressBar value={tracker.percent} className="mt-3" />
            </div>

            <div className="rounded-2xl bg-primary-container p-5 text-on-primary journey-card-shadow md:col-span-3">
              <p className="text-xs font-bold uppercase tracking-wide text-inverse-primary">What&rsquo;s next</p>
              {tracker.next ? (
                <>
                  <p className="mt-1 flex items-center gap-2 text-xl font-black">
                    <Icon name={tracker.next.icon} size={24} /> {tracker.next.title}
                  </p>
                  <p className="mt-1 text-primary-fixed">{tracker.next.status}.</p>
                  <p className="mt-2 text-sm text-primary-fixed/90">{tracker.next.explained}</p>
                  <div className="mt-3">
                    <StepAction step={tracker.next} />
                  </div>
                </>
              ) : tracker.allDone ? (
                <>
                  <p className="mt-1 text-xl font-black">
                    {started ? "Nothing left to do. See you soon!" : "You've done everything! 🙌"}
                  </p>
                  {!started && (
                    <p className="mt-1 text-primary-fixed">
                      We&rsquo;re confirming your start date and will let you know here and by email.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="mt-1 text-xl font-black">Nothing for you to do right now</p>
                  <p className="mt-1 text-primary-fixed">
                    We&rsquo;re waiting on: {tracker.waiting.map((w) => w.title.toLowerCase()).join(", ")}. We&rsquo;ll
                    email you as soon as anything changes.
                  </p>
                </>
              )}
            </div>
          </section>

          {/* ── Every step ────────────────────────────────── */}
          <h2 className="mt-10 text-xl font-black text-on-surface">Your steps</h2>
          <ol className="mt-4 flex flex-col gap-4">
            {tracker.steps.map((st) => {
              const chip = STATE_CHIP[st.state];
              return (
                <li key={st.key} className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 journey-card-shadow">
                  <div className="flex flex-wrap items-start gap-4">
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                        st.state === "done" ? "bg-teal-accent text-tertiary" : "gradient-purple-pink text-on-primary"
                      }`}
                    >
                      <Icon name={st.state === "done" ? "check" : st.icon} size={26} fill={st.state === "done"} />
                    </span>
                    <div className="min-w-0 flex-[1_1_14rem]">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold text-on-surface">{st.title}</h3>
                        <Chip tone={chip.tone}>{chip.label}</Chip>
                      </div>
                      <p className="mt-1 text-sm font-bold text-on-surface">{st.status}</p>
                      {st.state !== "done" && <p className="mt-1 text-sm text-on-surface-variant">{st.explained}</p>}
                      <Timeline step={st} />
                      {st.note && (
                        <p className="mt-3 rounded-lg bg-tertiary-fixed/40 p-3 text-sm text-on-tertiary-fixed-variant">
                          <Icon name="chat" size={16} className="align-middle" /> {st.note}
                        </p>
                      )}
                      {st.state !== "done" && (
                        <p className="mt-2 text-xs text-on-surface-variant">
                          <strong>What to expect:</strong> {st.expect}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      <StepAction step={st} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {/* ── Documents ───────────────────────────────────── */}
      {hasRecord && (
        <section className="mt-10 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 journey-card-shadow">
          <h2 className="flex items-center gap-2 font-black text-on-surface">
            <Icon name="folder_open" className="text-secondary" size={22} /> Your documents
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Copies of everything you&rsquo;ve signed or sent us. Download them to keep for your records.
          </p>
          <div className="mt-2">
            <DocumentList docs={documents} empty="Nothing yet. Your signed contract will appear here once you've signed it." />
          </div>
        </section>
      )}

      {/* ── Details ─────────────────────────────────────── */}
      <section className="mt-10 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 journey-card-shadow">
        <h2 className="flex items-center gap-2 font-black text-on-surface">
          <Icon name="badge" className="text-secondary" size={22} /> Your details
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {[
            ["Name", profile.fullName],
            ["Email", profile.email],
            ["Home address", record.address],
            ["Job role", record.jobTitle || profile.roleTag],
            ["Pay", formatSalary(record)],
            ["Contractual hours", record.contractHours],
            [started ? "Start date" : "Expected start date", formatDate(record.startDate)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-on-surface-variant">{k}</dt>
              <dd className="whitespace-pre-line font-bold text-on-surface">{v || "To be confirmed"}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-on-surface-variant">
          Something not right? Email <ContactEmail className="font-bold text-secondary" /> and we&rsquo;ll fix it.
        </p>
        {record.offerSignature && (
          <Link href="/offer" className="mt-2 inline-block text-sm font-bold text-secondary">
            View your signed contract →
          </Link>
        )}
      </section>
    </div>
  );
}
