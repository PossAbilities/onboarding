import "server-only";
import {
  getCandidateRecord,
  getProfileById,
  getRecruitmentSettings,
  getReferences,
} from "./recruitment-data";
import {
  REFERENCE_KIND_LABEL,
  findGaps,
  formatDate,
  formatMonth,
  renderContract,
  sanitizeHtml,
  type CandidateRecord,
  type CandidateReference,
} from "./recruitment";
import { EMPLOYER_QS, PERSONAL_QS, REFEREE_DETAIL_LABELS } from "./referee-questions";
import { htmlToBlocks, renderPdf, type Block } from "./pdf";
import type { Profile } from "./types";

/**
 * Downloadable onboarding documents.
 *
 *  - Candidates can download their own signed contract, signed reference
 *    permission and employment history.
 *  - Admins can download those for anyone, plus each returned reference.
 *    References are never offered to the candidate.
 *
 * `buildDocument` returns the PDF bytes, so the same function can later feed
 * an API push (e.g. to ElementSuite) as well as the download link.
 */

export type DocId = "contract" | "reference-permission" | "employment-history" | `reference-${string}`;

export interface DocListing {
  id: DocId;
  title: string;
  detail: string;
  href: string;
}

const DOC_ID_RE = /^(contract|reference-permission|employment-history|reference-[A-Za-z0-9_-]{1,80})$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidDocId(id: string): id is DocId {
  return DOC_ID_RE.test(id);
}

export function isValidUserId(id: string): boolean {
  // Real accounts use UUIDs; demo mode uses short ids like "u_demo".
  return UUID_RE.test(id) || /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export function downloadHref(userId: string, docId: DocId): string {
  return `/download/${encodeURIComponent(userId)}/${encodeURIComponent(docId)}`;
}

/** Which documents exist for this person, from the viewer's point of view. */
export function listDocuments(
  userId: string,
  rec: CandidateRecord,
  refs: CandidateReference[],
  { forAdmin }: { forAdmin: boolean },
): DocListing[] {
  const out: DocListing[] = [];
  if (rec.offerSignature) {
    out.push({
      id: "contract",
      title: "Signed contract",
      detail: `Signed ${formatDate(rec.offerSignature.signedAt)}`,
      href: downloadHref(userId, "contract"),
    });
  }
  if (rec.referencePermission) {
    out.push({
      id: "reference-permission",
      title: "Permission to request references",
      detail: `Signed ${formatDate(rec.referencePermission.signedAt)}`,
      href: downloadHref(userId, "reference-permission"),
    });
  }
  if (rec.employmentHistory && rec.employmentSubmittedAt) {
    out.push({
      id: "employment-history",
      title: "Employment history",
      detail: `Submitted ${formatDate(rec.employmentSubmittedAt)}`,
      href: downloadHref(userId, "employment-history"),
    });
  }
  if (forAdmin) {
    for (const r of refs) {
      if (r.status !== "received" || !r.response) continue;
      const id = `reference-${r.id}` as DocId;
      if (!isValidDocId(id)) continue;
      out.push({
        id,
        title: `Reference: ${r.refereeName || "Referee"}`,
        detail: `${REFERENCE_KIND_LABEL[r.kind]} · returned ${formatDate(r.receivedAt)}`,
        href: downloadHref(userId, id),
      });
    }
  }
  return out;
}

const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "document";

/**
 * Build one document as a PDF. Returns null if it doesn't exist or the viewer
 * may not have it. The caller must already have checked that the viewer is
 * signed in with two-factor and is either this person or an admin.
 */
export async function buildDocument(
  viewer: Profile,
  userId: string,
  docId: DocId,
): Promise<{ filename: string; bytes: Uint8Array } | null> {
  if (viewer.id !== userId && !viewer.isAdmin) return null;
  const isRef = docId.startsWith("reference-") && docId !== "reference-permission";
  if (isRef && !viewer.isAdmin) return null; // references are HR-only

  const [person, rec] = await Promise.all([
    viewer.id === userId ? Promise.resolve(viewer) : getProfileById(userId),
    getCandidateRecord(userId),
  ]);
  if (!person || !rec) return null;
  const name = person.fullName || person.email;
  const base = slug(name);

  if (docId === "contract") {
    const sig = rec.offerSignature;
    if (!sig) return null;
    let html = sig.documentHtml ? sanitizeHtml(sig.documentHtml) : null;
    if (!html) {
      // Signed before copies were saved: rebuild from the current template,
      // dated the day they signed.
      const settings = await getRecruitmentSettings();
      html = renderContract(settings.offerLetterHtml, {
        fullName: person.fullName,
        department: person.department,
        roleTag: person.roleTag,
        record: rec,
        today: sig.signedAt,
      });
    }
    const bytes = await renderPdf({
      title: "Conditional Offer of Employment",
      subtitle: `${name} · ${rec.jobTitle || person.roleTag}`,
      person: name,
      blocks: htmlToBlocks(html),
      signature: sig,
      signatureNote:
        "Accepted online: the signer confirmed the drawn signature and typed name are their legally binding electronic signature.",
    });
    return { filename: `${base}-signed-contract.pdf`, bytes };
  }

  if (docId === "reference-permission") {
    const sig = rec.referencePermission;
    if (!sig) return null;
    const html = sig.documentHtml
      ? sanitizeHtml(sig.documentHtml)
      : sanitizeHtml((await getRecruitmentSettings()).referencePermissionHtml);
    const bytes = await renderPdf({
      title: "Permission to request references",
      subtitle: name,
      person: name,
      blocks: htmlToBlocks(html),
      signature: sig,
    });
    return { filename: `${base}-reference-permission.pdf`, bytes };
  }

  if (docId === "employment-history") {
    const h = rec.employmentHistory;
    if (!h || !rec.employmentSubmittedAt) return null;
    const blocks: Block[] = [
      { type: "field", label: "Left education / first job", value: formatMonth(h.leftEducation) },
      { type: "field", label: "Submitted", value: formatDate(rec.employmentSubmittedAt) },
      { type: "heading", text: "Jobs (most recent first)" },
    ];
    for (const e of [...h.entries].sort((a, b) => b.startMonth.localeCompare(a.startMonth))) {
      blocks.push(
        { type: "paragraph", runs: [{ text: e.employer || "Employer", bold: true }, { text: e.careOrEducation ? "  (health & social care / education)" : "" }] },
        { type: "field", label: "Job title", value: e.jobTitle },
        { type: "field", label: "Dates", value: `${formatMonth(e.startMonth)} to ${e.endMonth ? formatMonth(e.endMonth) : "present"}` },
        { type: "field", label: "Reason for leaving", value: e.reasonForLeaving },
        { type: "rule" },
      );
    }
    const gaps = findGaps(h.leftEducation, h.entries);
    if (gaps.length) {
      blocks.push({ type: "heading", text: "Gaps explained" });
      for (const g of gaps) {
        const when = `${formatMonth(g.from)}${g.from !== g.to ? ` to ${formatMonth(g.to)}` : ""}`;
        const why = h.gaps.find((x) => x.from === g.from && x.to === g.to)?.explanation || "Not explained";
        blocks.push({ type: "field", label: when, value: why });
      }
    }
    const bytes = await renderPdf({
      title: "Employment history",
      subtitle: `${name} · ${rec.jobTitle || person.roleTag}`,
      person: name,
      blocks,
    });
    return { filename: `${base}-employment-history.pdf`, bytes };
  }

  // A returned reference (admins only, checked above).
  const refId = docId.slice("reference-".length);
  const refs = await getReferences(userId, { withSecrets: true });
  const r = refs.find((x) => x.id === refId);
  if (!r || r.status !== "received" || !r.response) return null;
  const qs = r.kind === "personal" ? PERSONAL_QS : EMPLOYER_QS;
  const resp = r.response;
  const blocks: Block[] = [
    { type: "heading", text: "About the reference" },
    { type: "field", label: "Candidate", value: name },
    { type: "field", label: "Type", value: REFERENCE_KIND_LABEL[r.kind] },
    { type: "field", label: "Requested", value: formatDate(r.requestedAt) || "-" },
    { type: "field", label: "Returned", value: formatDate(r.receivedAt) || "-" },
    { type: "heading", text: "Referee" },
  ];
  for (const k of ["referee_name", "referee_position", "organisation", "phone"]) {
    if (resp[k]) blocks.push({ type: "field", label: REFEREE_DETAIL_LABELS[k]!, value: resp[k]! });
  }
  if (!resp.referee_name && r.refereeName) blocks.push({ type: "field", label: "Referee name", value: r.refereeName });
  if (r.refereeEmail) blocks.push({ type: "field", label: "Referee email", value: r.refereeEmail });
  blocks.push({ type: "heading", text: "Answers" });
  const shown = new Set(["confirm", "referee_name", "referee_position", "organisation", "phone", "comments"]);
  for (const q of qs) {
    shown.add(q.key);
    shown.add(`${q.key}_details`);
    let value = resp[q.key] ?? "";
    if (q.type === "month" && value) value = formatMonth(value);
    blocks.push({ type: "field", label: q.label, value });
    if (resp[`${q.key}_details`]) blocks.push({ type: "field", label: "Details", value: resp[`${q.key}_details`]! });
  }
  // Anything else the form stored (older question sets).
  for (const [k, v] of Object.entries(resp)) {
    if (!shown.has(k) && v) blocks.push({ type: "field", label: k.replace(/_/g, " "), value: v });
  }
  if (resp.comments) blocks.push({ type: "field", label: REFEREE_DETAIL_LABELS.comments!, value: resp.comments });
  if (resp.confirm === "yes") {
    blocks.push({
      type: "paragraph",
      runs: [{ text: "The referee confirmed the information is accurate to the best of their knowledge.", italic: true }],
    });
  }
  const bytes = await renderPdf({
    title: `Reference: ${r.refereeName || "Referee"}`,
    subtitle: `For ${name} · Confidential, HR only`,
    person: name,
    blocks,
  });
  return { filename: `${base}-reference-${slug(r.refereeName || r.id)}.pdf`, bytes };
}
