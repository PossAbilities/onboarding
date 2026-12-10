import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { siteUrl } from "@/lib/config";
import {
  getCandidateRecord,
  getProfileById,
  getRecruitmentSettings,
  getReferences,
} from "@/lib/recruitment-data";
import {
  computeChecklist,
  computeSteps,
  emptyRecord,
  findGaps,
  formatDate,
  formatMonth,
  type ChecklistKey,
} from "@/lib/recruitment";
import { Avatar } from "@/components/ui/Avatar";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/Icon";
import { DeleteStarter } from "../../DeleteStarter";
import { RetentionMark } from "../../RetentionMark";
import { ResendInvite } from "../../ResendInvite";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { DocumentList } from "@/components/documents/DocumentList";
import { listDocuments } from "@/lib/documents";
import {
  AdminChecklist,
  AdminReferences,
  CandidateDetailsForm,
  ResetOfferButton,
  StartDatePanel,
  StepEditor,
} from "./AdminCandidate";

export const metadata: Metadata = { title: "Admin · Candidate" };

function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5 journey-card-shadow">
      <h2 className="flex items-center gap-2 text-lg font-black text-on-surface">
        <Icon name={icon} className="text-secondary" size={22} /> {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 py-1.5 text-sm">
      <span className="text-on-surface-variant">{label}</span>
      <span className="font-bold text-on-surface">{value || "—"}</span>
    </div>
  );
}

export default async function CandidatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const profile = await getProfileById(id);
  if (!profile) notFound();
  const [record, references, settings] = await Promise.all([
    getCandidateRecord(id),
    // Admin-only page: includes referee links and responses.
    getReferences(id, { withSecrets: true }),
    getRecruitmentSettings(),
  ]);
  const rec = record ?? emptyRecord(id);
  const checklist = computeChecklist(rec, references);
  const tracker = computeSteps(rec, references);
  const history = rec.employmentHistory;
  const gaps = history ? findGaps(history.leftEducation, history.entries) : [];
  const documents = listDocuments(id, rec, references, { forAdmin: true });

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/admin/starters"
        className="inline-flex items-center gap-1 text-sm font-bold text-secondary"
      >
        <Icon name="arrow_back" size={18} /> All starters
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Avatar src={profile.avatarUrl} name={profile.fullName} size={56} />
        <div className="min-w-0 flex-[1_1_14rem]">
          <h1 className="text-3xl font-black text-on-surface">
            {profile.fullName}
          </h1>
          <p className="break-words text-on-surface-variant">
            {profile.email} · {rec.jobTitle || profile.roleTag}
            {profile.department ? ` · ${profile.department}` : ""}
          </p>
          {profile.status === "invited" && (
            <div className="mt-2">
              <ResendInvite userId={profile.id} />
            </div>
          )}
        </div>
        <div className="w-full rounded-xl bg-surface-container-lowest p-4 journey-card-shadow sm:w-64">
          <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Onboarding
          </p>
          <p className="text-2xl font-black text-primary-container">
            {tracker.done}/{tracker.total} steps · {tracker.percent}%
          </p>
          <ProgressBar value={tracker.percent} className="mt-1" />
        </div>
      </div>

      {!record && (
        <p className="mt-4 rounded-xl bg-tertiary-fixed/40 px-4 py-3 text-sm font-bold text-on-tertiary-fixed-variant">
          This person doesn&rsquo;t have an onboarding record yet. Saving their
          details below starts one, and their onboarding dashboard appears the
          next time they sign in.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-6 lg:col-span-3">
          <Panel title="Onboarding steps" icon="checklist">
            <p className="text-sm text-on-surface-variant">
              Update a step whenever something changes. It appears on their dashboard straight away, and they get a branded email telling them to take a look.
            </p>
            <ul className="mt-2 divide-y divide-outline-variant/40">
              {tracker.steps.map((st) => (
                <StepEditor
                  key={st.key}
                  userId={id}
                  step={st.key}
                  title={st.title}
                  icon={st.icon}
                  status={st.status}
                  state={st.state}
                  progress={rec.stepProgress[st.key] ?? {}}
                />
              ))}
            </ul>
            {(rec.workedInCare !== null || rec.workedWithVulnerable !== null) && (
              <div className="mt-3 rounded-lg bg-surface-container-low p-3 text-sm">
                <Row label="Ever worked in health & social care or education?" value={rec.workedInCare === null ? null : rec.workedInCare ? "Yes" : "No"} />
                <Row label="Ever worked with vulnerable adults or people?" value={rec.workedWithVulnerable === null ? null : rec.workedWithVulnerable ? "Yes" : "No"} />
              </div>
            )}
          </Panel>

          <Panel title="Start date" icon="celebration">
            <StartDatePanel
              userId={id}
              startDate={rec.startDate}
              confirmedAt={rec.startConfirmedAt}
              allDone={tracker.allDone}
            />
          </Panel>

          <Panel title="References" icon="contact_mail">
            <AdminReferences
              userId={id}
              references={references}
              linkBase={siteUrl}
            />
          </Panel>

          <Panel title="Employment history" icon="work_history">
            {!history ? (
              <p className="text-sm text-on-surface-variant">
                Not started yet.
              </p>
            ) : (
              <>
                <p className="text-sm text-on-surface-variant">
                  Left education / first job:{" "}
                  <strong>{formatMonth(history.leftEducation)}</strong>
                  {rec.employmentSubmittedAt
                    ? ` · Submitted ${formatDate(rec.employmentSubmittedAt)}`
                    : " · Draft (not submitted)"}
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                      <tr>
                        <th className="py-2 pr-3">Employer</th>
                        <th className="py-2 pr-3">Role</th>
                        <th className="py-2 pr-3">Dates</th>
                        <th className="py-2">Reason for leaving</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/40">
                      {[...history.entries]
                        .sort((a, b) =>
                          b.startMonth.localeCompare(a.startMonth),
                        )
                        .map((e) => (
                          <tr key={e.id}>
                            <td className="py-2 pr-3 font-bold text-on-surface">
                              {e.employer}
                              {e.careOrEducation && (
                                <Chip tone="teal" className="ml-2">
                                  Care / Ed
                                </Chip>
                              )}
                            </td>
                            <td className="py-2 pr-3">{e.jobTitle}</td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {formatMonth(e.startMonth)} –{" "}
                              {e.endMonth ? formatMonth(e.endMonth) : "Present"}
                            </td>
                            <td className="py-2 text-on-surface-variant">
                              {e.reasonForLeaving || "—"}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                {gaps.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm font-bold text-on-surface">
                      Gaps explained
                    </p>
                    <ul className="mt-1 flex flex-col gap-1 text-sm">
                      {gaps.map((g) => (
                        <li key={`${g.from}_${g.to}`}>
                          <strong>
                            {formatMonth(g.from)}
                            {g.from !== g.to ? ` – ${formatMonth(g.to)}` : ""}:
                          </strong>{" "}
                          {history.gaps.find(
                            (x) => x.from === g.from && x.to === g.to,
                          )?.explanation || (
                            <span className="text-error">Not explained</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </Panel>
          <details className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5">
            <summary className="cursor-pointer font-black text-on-surface">HR checklist (detailed)</summary>
            <div className="mt-3">
              <AdminChecklist
                userId={id}
                items={checklist.items}
                overridden={Object.keys(rec.checks).filter(
                  (k) => rec.checks[k as ChecklistKey],
                )}
              />
            </div>
          </details>
        </div>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Panel title="Documents" icon="folder_open">
            <p className="text-sm text-on-surface-variant">
              PDF copies for their HR file. References are for HR only; the candidate can&rsquo;t see them.
            </p>
            <div className="mt-2">
              <DocumentList docs={documents} empty="Nothing to download yet. The signed contract appears here once they've signed." />
            </div>
          </Panel>

          <Panel title="Details, pay & contract" icon="badge">
            <CandidateDetailsForm
              userId={id}
              record={rec}
              person={{ fullName: profile.fullName, department: profile.department, roleTag: profile.roleTag }}
              templateHtml={settings.offerLetterHtml}
            />
          </Panel>

          <Panel title="Recruitment steps" icon="flag">
            <Row
              label="Contract signed"
              value={
                rec.offerSignature ? (
                  <span className="flex flex-col items-end">
                    {rec.offerSignature.signedName},{" "}
                    {formatDate(rec.offerSignature.signedAt)}
                    <ResetOfferButton userId={id} />
                  </span>
                ) : null
              }
            />
            {rec.offerSignature?.signatureData && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={rec.offerSignature.signatureData}
                alt="Offer signature"
                className="ml-auto h-12 rounded bg-white px-2"
              />
            )}
            <Row
              label="Reference permission signed"
              value={
                rec.referencePermission
                  ? formatDate(rec.referencePermission.signedAt)
                  : null
              }
            />
            <Row
              label="DBS application (candidate)"
              value={formatDate(rec.dbsSubmittedAt)}
            />
          </Panel>

          <Panel title="Right to work" icon="public">
            <Row
              label="Nationality group"
              value={
                rec.rtwRoute === "british"
                  ? "British citizen"
                  : rec.rtwRoute === "rest_of_world"
                    ? "Rest of the world"
                    : null
              }
            />
            {rec.rtwRoute === "rest_of_world" && (
              <Row
                label="Share code"
                value={<span className="font-mono">{rec.shareCode}</span>}
              />
            )}
            <Row label="Details given" value={formatDate(rec.rtwSubmittedAt)} />
          </Panel>

          <Panel title="Driving for business" icon="directions_car">
            {rec.drivesForBusiness === null ? (
              <p className="text-sm text-on-surface-variant">
                Not answered yet.
              </p>
            ) : !rec.drivesForBusiness ? (
              <p className="text-sm text-on-surface-variant">
                Doesn&rsquo;t drive for work.
              </p>
            ) : (
              <>
                <Row label="Insurer" value={rec.driving?.insurer} />
                <Row label="Policy number" value={rec.driving?.policyNumber} />
                <Row
                  label="Insurance expiry"
                  value={formatDate(rec.driving?.insuranceExpiry)}
                />
                <Row
                  label="Business use cover"
                  value={rec.driving?.businessUseCover ? "Yes" : "No"}
                />
                <Row
                  label="Licence (last 8)"
                  value={
                    <span className="font-mono">
                      {rec.driving?.licenceLast8}
                    </span>
                  }
                />
                <Row
                  label="Check code (case sensitive)"
                  value={
                    <span className="font-mono">{rec.driving?.checkCode}</span>
                  }
                />
                <Row
                  label="Vehicle checklist"
                  value={`${rec.driving?.vehicleChecks.length ?? 0} items confirmed`}
                />
                <Row
                  label="Submitted"
                  value={formatDate(rec.drivingSubmittedAt)}
                />
                <a
                  href="https://www.gov.uk/check-driving-information"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-secondary"
                >
                  Check licence on gov.uk <Icon name="open_in_new" size={16} />
                </a>
              </>
            )}
          </Panel>
        </div>
      </div>

      {!profile.isAdmin && (
        <section className="mt-10 border-t border-outline-variant/50 pt-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">Left or not hired</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Our rule: we keep a leaver&rsquo;s data for 12 months after they leave, and an applicant&rsquo;s for 6 months
            if they aren&rsquo;t hired. Mark them here and it&rsquo;s deleted automatically on the right day.
          </p>
          <div className="mt-3 max-w-md">
            <RetentionMark userId={profile.id} current={profile.retention ?? null} />
          </div>
        </section>
      )}

      {!profile.isAdmin && (
        <section className="mt-10 border-t border-outline-variant/50 pt-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">Delete this person</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            For someone who isn&rsquo;t joining. Removes everything we hold about them.
          </p>
          <div className="mt-3 max-w-md">
            <DeleteStarter userId={profile.id} name={profile.fullName} goTo="/admin/starters" />
          </div>
        </section>
      )}
    </div>
  );
}
