import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { getCandidateRecord, getRecruitmentSettings } from "@/lib/recruitment-data";
import { emptyRecord, stepDef } from "@/lib/recruitment";
import { TaskHeader } from "@/components/recruitment/TaskHeader";
import { DbsConfirm } from "@/components/recruitment/DbsConfirm";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = { title: "DBS check" };

export default async function DbsPage() {
  const profile = await requireProfile();
  const [record, settings] = await Promise.all([getCandidateRecord(profile.id), getRecruitmentSettings()]);
  const rec = record ?? emptyRecord(profile.id);
  const def = stepDef("dbs");
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <TaskHeader title={def.title} icon={def.icon} explained={def.explained} />
      <section className="mt-8 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 journey-card-shadow">
        <h2 className="text-lg font-black text-on-surface">What to do</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-on-surface">
          <li>
            Look out for an email from <strong>Ucheck</strong>. It has a link to your DBS application (check your junk
            folder too).
          </li>
          <li>Fill in the application. It takes about 15 minutes.</li>
          <li>
            Verify your ID with <strong>3 documents</strong> from the list below. You can do this digitally, or bring them
            into your local PossAbilities office.
          </li>
          <li>Come back here and press the button below to let us know you&rsquo;ve done it.</li>
        </ol>
        <details className="mt-4 rounded-lg bg-surface-container-low p-4 text-sm">
          <summary className="cursor-pointer font-bold text-on-surface">Accepted forms of ID (you&rsquo;ll need 3)</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-on-surface-variant">
            {settings.dbsIdList.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </details>
        <DbsConfirm done={!!rec.dbsSubmittedAt} />
        <p className="mt-4 flex items-start gap-1.5 text-sm text-on-surface-variant">
          <Icon name="info" size={18} /> {def.expect}
        </p>
      </section>
    </div>
  );
}
