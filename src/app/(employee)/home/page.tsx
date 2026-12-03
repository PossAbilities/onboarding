import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { JOURNEY_ENABLED } from "@/lib/features";
import { getCandidateRecord, getReferences } from "@/lib/recruitment-data";
import { computeSteps, emptyRecord } from "@/lib/recruitment";
import { OnboardingDashboard } from "@/components/onboarding/OnboardingDashboard";
import { listDocuments } from "@/lib/documents";
import { JourneyHome } from "./JourneyHome";

export const metadata: Metadata = { title: "My onboarding" };
export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (JOURNEY_ENABLED) return <JourneyHome />;
  const profile = await requireProfile();
  const [record, references] = await Promise.all([
    getCandidateRecord(profile.id),
    getReferences(profile.id),
  ]);
  if (!record && profile.isAdmin) redirect("/admin");
  const rec = record ?? emptyRecord(profile.id);
  return (
    <OnboardingDashboard
      profile={profile}
      record={rec}
      tracker={computeSteps(rec, references)}
      hasRecord={!!record}
      documents={record ? listDocuments(profile.id, rec, references, { forAdmin: false }) : []}
    />
  );
}
