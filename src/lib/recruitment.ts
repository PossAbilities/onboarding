/**
 * Digital recruitment / pre-employment onboarding.
 *
 * Client-safe: shared types, the onboarding task catalogue (copy from HR's
 * "Digital Recruitment Process" brief), default settings and the checklist
 * logic. Server-side reads/writes live in `recruitment-data.ts`.
 *
 * Flow for a new candidate:
 *   admin sets them up → invite email → first login shows the congratulations
 *   pop-up + welcome video → conditional offer letter (confetti + e-sign) →
 *   home page with a progress banner and the onboarding tasks/checklist.
 */

export type RtwRoute = "british" | "rest_of_world";
export type ReferenceKind = "employer" | "care_education" | "personal";
export type ReferenceStatus = "draft" | "requested" | "received";

export interface Signature {
  signedName: string;
  signatureData: string | null; // PNG data URL of the drawn signature
  signedAt: string;
  /**
   * The exact (sanitised) document text they signed, saved at signing so the
   * downloadable copy never changes if the template is edited later.
   * Missing on signatures made before Dec 2026.
   */
  documentHtml?: string | null;
}

export interface EmploymentEntry {
  id: string;
  employer: string;
  jobTitle: string;
  startMonth: string; // "YYYY-MM"
  endMonth: string; // "YYYY-MM", or "" while still employed there
  careOrEducation: boolean; // health & social care or education role
  reasonForLeaving: string;
}

export interface EmploymentGap {
  from: string; // "YYYY-MM" — first month not covered
  to: string; // "YYYY-MM" — last month not covered
  explanation: string;
}

export interface EmploymentHistory {
  leftEducation: string; // "YYYY-MM" the candidate left education / started work
  entries: EmploymentEntry[];
  gaps: EmploymentGap[];
}

export interface DrivingDetails {
  vehicleChecks: string[]; // vehicle checklist items the candidate confirmed
  insurer: string;
  policyNumber: string;
  insuranceExpiry: string; // "YYYY-MM-DD"
  businessUseCover: boolean;
  licenceLast8: string; // last 8 characters of the driving licence number
  checkCode: string; // DVLA "view driving licence" share code (case sensitive)
}

/** Keys of the HR checklist, in display order. */
export type ChecklistKey =
  | "offer_letter"
  | "reference_permission"
  | "reference_details"
  | "dbs_application"
  | "health_questionnaire"
  | "employment_history"
  | "right_to_work"
  | "references_received"
  | "dbs_complete"
  | "health_clearance"
  | "driving";

export interface CheckMark {
  done: boolean;
  at: string;
  by: string; // admin name, "Candidate", or the API key source (e.g. "Ucheck")
  note?: string;
}

/** One candidate's recruitment record (one per starter). */
export interface CandidateRecord {
  userId: string;
  // Captured by admin at setup.
  address: string;
  dateOfBirth: string; // "YYYY-MM-DD"
  niNumber: string;
  jobTitle: string;
  salary: string; // legacy free text; new records use salaryType + salaryAmount
  salaryType: SalaryType;
  salaryAmount: string; // number as typed, e.g. "24500" or "12.60"
  contractHours: string;
  startDate: string; // "YYYY-MM-DD" (expected start date)
  /** A contract written just for this person (HTML). null = use the generic template. */
  contractHtml: string | null;
  /** Which onboarding steps apply to this person. null = the defaults. */
  steps: StepKey[] | null;
  /** Admin-recorded progress for each step (dates, outcome, note). */
  stepProgress: Partial<Record<StepKey, StepProgress>>;
  /** Candidate's answers on the references page. */
  workedInCare: boolean | null; // ever worked in health & social care or education
  workedWithVulnerable: boolean | null; // ever worked with vulnerable adults or people
  healthCompletedAt: string | null; // candidate says they've done the questionnaire
  /** Newest-first feed of updates shown on the dashboard. */
  updates: CandidateUpdate[];
  /** Set when an admin confirms the start date (triggers the celebration). */
  startConfirmedAt: string | null;
  // Candidate progress.
  welcomeWatchedAt: string | null;
  offerSignature: Signature | null;
  referencePermission: Signature | null;
  referencesSubmittedAt: string | null;
  dbsSubmittedAt: string | null;
  employmentHistory: EmploymentHistory | null;
  employmentSubmittedAt: string | null;
  rtwRoute: RtwRoute | null;
  shareCode: string;
  rtwSubmittedAt: string | null;
  drivesForBusiness: boolean | null;
  driving: DrivingDetails | null;
  drivingSubmittedAt: string | null;
  // Manual ticks / overrides by admins or the inbound API.
  checks: Partial<Record<ChecklistKey, CheckMark>>;
  updatedAt: string | null;
}

export interface CandidateReference {
  id: string;
  userId: string;
  kind: ReferenceKind;
  refereeName: string;
  refereeEmail: string;
  refereePhone: string;
  organisation: string;
  refereePosition: string; // referee's job title
  candidateRole: string; // the candidate's role at that organisation
  relationship: string; // for personal references
  startMonth: string;
  endMonth: string;
  status: ReferenceStatus;
  token: string; // secret for the referee's online form
  requestedAt: string | null;
  lastSentAt: string | null;
  reminderCount: number;
  receivedAt: string | null;
  response: Record<string, string> | null;
  lastError: string | null;
  createdAt: string;
}

export type SalaryType = "annual" | "hourly" | "";

/** The onboarding steps an admin can switch on for each candidate. */
export type StepKey =
  | "contract"
  | "personal_reference"
  | "employment_reference"
  | "dbs"
  | "right_to_work"
  | "health"
  | "employment_history"
  | "driving";

export interface StepProgress {
  sentAt?: string; // "YYYY-MM-DD" — sent off / requested
  expectedAt?: string; // "YYYY-MM-DD" — when we expect it back
  completedAt?: string; // "YYYY-MM-DD" — back / complete
  outcome?: "clear" | "not_clear" | "";
  note?: string; // shown to the candidate
  updatedAt?: string;
  updatedBy?: string;
}

export interface CandidateUpdate {
  id: string;
  at: string;
  title: string;
  body: string;
  step?: StepKey | "start";
}

export function emptyRecord(userId: string): CandidateRecord {
  return {
    userId,
    address: "",
    dateOfBirth: "",
    niNumber: "",
    jobTitle: "",
    salary: "",
    salaryType: "",
    salaryAmount: "",
    contractHours: "",
    startDate: "",
    contractHtml: null,
    steps: null,
    stepProgress: {},
    workedInCare: null,
    workedWithVulnerable: null,
    healthCompletedAt: null,
    updates: [],
    startConfirmedAt: null,
    welcomeWatchedAt: null,
    offerSignature: null,
    referencePermission: null,
    referencesSubmittedAt: null,
    dbsSubmittedAt: null,
    employmentHistory: null,
    employmentSubmittedAt: null,
    rtwRoute: null,
    shareCode: "",
    rtwSubmittedAt: null,
    drivesForBusiness: null,
    driving: null,
    drivingSubmittedAt: null,
    checks: {},
    updatedAt: null,
  };
}

/* ───────────────────────────── Settings ─────────────────────────────
 * Admin-editable (Admin → Recruitment Setup). Stored in app_settings under
 * the `recruitment` key; these are the defaults.
 */
export interface RecruitmentSettings {
  welcomeTitle: string;
  welcomeMessage: string;
  welcomeVideoUrl: string | null;
  welcomeVideoLabel: string;
  offerLetterHtml: string;
  referencePermissionHtml: string;
  dbsIdList: string[];
  rtwBritish: string[];
  rtwRestOfWorld: string[];
  vehicleChecklist: string[];
  referenceFormUrl: string | null; // optional PDF attached to reference requests
  reminderDays: number;
  maxReminders: number;
}

export const OFFER_MERGE_TAGS = [
  { tag: "{{full_name}}", label: "Full name" },
  { tag: "{{first_name}}", label: "First name" },
  { tag: "{{address}}", label: "Address" },
  { tag: "{{job_title}}", label: "Job role" },
  { tag: "{{department}}", label: "Department" },
  { tag: "{{salary}}", label: "Pay (e.g. £24,500 per year / £12.60 per hour)" },
  { tag: "{{contract_hours}}", label: "Contracted hours" },
  { tag: "{{start_date}}", label: "Start date" },
  { tag: "{{today}}", label: "Today's date" },
];

/**
 * The offer letter wording used before Dec 2026. If Recruitment Setup was saved
 * while this was still the default, the stored copy is identical to it; treat
 * that as "not customised" so the current default is used instead.
 */
export const LEGACY_OFFER_LETTER_HTML = `<p>{{today}}</p>
<p>{{full_name}}<br/>{{address}}</p>
<h3>Contract of employment</h3>
<p>Dear {{first_name}},</p>
<p>We are delighted to offer you the position of <strong>{{job_title}}</strong> with PossAbilities CIC.</p>
<ul>
<li><strong>Job role:</strong> {{job_title}}</li>
<li><strong>Pay:</strong> {{salary}}</li>
<li><strong>Contractual hours:</strong> {{contract_hours}}</li>
<li><strong>Expected start date:</strong> {{start_date}}</li>
</ul>
<p>Your employment is subject to the following being completed to our satisfaction: satisfactory references, an Enhanced DBS check, proof of your right to work in the UK, and Occupational Health clearance. Your onboarding dashboard shows the progress of each one.</p>
<p>Please read this contract carefully and sign below to accept.</p>
<p>Welcome to the Poss family!</p>`;

export const DEFAULT_SETTINGS: RecruitmentSettings = {
  welcomeTitle: "Congratulations on being offered a role at PossAbilities!",
  welcomeMessage:
    "We're so pleased you're joining us. Before anything else, Rachel has a short message to welcome you to the Poss family.",
  welcomeVideoUrl: null,
  welcomeVideoLabel: "A welcome from Rachel",
  offerLetterHtml: `<p>{{today}}</p>
<p>{{full_name}}<br/>{{address}}</p>
<p>Dear {{first_name}},</p>
<h3>Conditional Offer of Employment for {{job_title}}</h3>
<p>We are delighted to inform you that you have been successful at interview and we are pleased to offer you the position of <strong>{{job_title}}</strong> with PossAbilities, subject to the conditions outlined below.</p>
<p>Your anticipated start date will be discussed upon successful completion of your onboarding.</p>
<p>You will receive a salary of {{salary}}, and you will be contracted to work {{contract_hours}}.</p>
<p>This conditional offer is subject to the successful completion of the following checks:</p>
<ul>
<li>Satisfactory references and/or conduct in past employments</li>
<li>Right to work in the UK</li>
<li>Satisfactory DBS / background check</li>
</ul>
<p>Once these checks have been satisfactorily completed (you can follow each one on your onboarding dashboard), we will confirm your appointment in writing. You will also be provided with a copy of your contract on your first day through our HR platform ElementSuite.</p>
<p>Please confirm your acceptance of this conditional offer by signing below within 7 days.</p>
<p>We are excited to welcome you to PossAbilities and look forward to working with you!</p>
<p>Warm regards,</p>
<p><strong>The HR Team</strong><br/><strong>PossAbilities</strong></p>`,
  referencePermissionHtml: `<p>I give permission for PossAbilities CIC to contact the referees I provide, on my behalf, to request references covering my previous employment and my character.</p>
<p>I understand that the information provided by my referees will be used to assess my suitability for employment, and will be handled in line with PossAbilities' data protection policy.</p>`,
  dbsIdList: [
    "Current valid passport (any nationality)",
    "Biometric Residence Permit (UK)",
    "Current UK driving licence (photocard)",
    "Birth certificate (UK and Channel Islands) issued at the time of birth",
    "Adoption certificate (UK and Channel Islands)",
    "Marriage / civil partnership certificate",
    "P45 or P60 statement (UK)",
    "Bank or building society statement (issued in the last 3 months)",
    "Utility bill (not mobile phone) issued in the last 3 months",
    "Council tax statement (issued in the last 12 months)",
  ],
  rtwBritish: [
    "Proof of National Insurance number — required",
    "Passport",
    "Birth certificate",
    "Adoption certificate",
    "Certificate of Registration",
    "Certificate of Naturalisation",
  ],
  rtwRestOfWorld: [
    "Proof of National Insurance number — required",
    "Passport",
    "Share Code check",
    "University enrolment letter (if attending university)",
    "University timetable with course name and your name clearly detailed",
    "Certificate of Sponsorship (if on a sponsorship visa)",
  ],
  vehicleChecklist: [
    "My vehicle has a valid MOT (if over 3 years old)",
    "My vehicle is taxed",
    "My insurance includes business use",
    "Tyres, lights, brakes and wipers are in good working order",
    "I will report any change to my licence, insurance or vehicle",
  ],
  referenceFormUrl: null,
  reminderDays: 3,
  maxReminders: 5,
};

/* ───────────────────────── Onboarding tasks ─────────────────────────
 * The task list shown to candidates, with HR's explanation for each.
 */
export interface OnboardingTask {
  key: ChecklistKey;
  title: string;
  icon: string;
  explained: string;
  href: string | null; // page where the candidate completes it
  optional?: boolean;
}

export const ONBOARDING_TASKS: OnboardingTask[] = [
  {
    key: "offer_letter",
    title: "Conditional Offer Letter",
    icon: "contract",
    explained:
      "You'll have already signed this. It sets out your salary and contractual hours.",
    href: "/offer",
  },
  {
    key: "reference_permission",
    title: "Permission to request references",
    icon: "approval_delegation",
    explained:
      "Please sign this document. It gives us permission to contact your referees on your behalf.",
    href: "/onboarding/references",
  },
  {
    key: "reference_details",
    title: "Reference Details",
    icon: "contact_mail",
    explained:
      "Please provide details for your referees. Your most recent employer and a personal reference are required. If you have ever worked in health & social care or education, we need a reference for each of those employments.",
    href: "/onboarding/references",
  },
  {
    key: "dbs_application",
    title: "DBS application",
    icon: "shield_person",
    explained:
      "You'll need to provide 3 forms of ID from the accepted list. You'll receive an email from Ucheck where you can complete your application. You can either use the digital option to verify your ID, or bring your documents into your local PossAbilities office.",
    href: "/onboarding#dbs",
  },
  {
    key: "health_questionnaire",
    title: "Health Questionnaire",
    icon: "health_and_safety",
    explained:
      "This will come to you from our Occupational Health provider. We ask for it to get a clear overview of any health conditions, so we can make sure any reasonable adjustments are in place for you.",
    href: "/onboarding#health",
  },
  {
    key: "employment_history",
    title: "Employment History",
    icon: "work_history",
    explained:
      "Please complete your entire employment history, going back to when you left education or started your first job. Include the start and finish months of each job, explain any gaps in employment, and give a reason for leaving any position in health & social care or education.",
    href: "/onboarding/employment-history",
  },
  {
    key: "right_to_work",
    title: "Right to Work",
    icon: "badge",
    explained:
      "You'll need to provide your right to work documents to prove you are eligible to work in the UK. Choose your nationality to see exactly what's needed.",
    href: "/onboarding/right-to-work",
  },
  {
    key: "driving",
    title: "Driving for business",
    icon: "directions_car",
    optional: true,
    explained:
      "Optional — only if you will drive as part of your job. You'll need to complete the vehicle checklist, provide your business insurance, and generate a code so we can check your licence.",
    href: "/onboarding/driving",
  },
];

export const CHECKLIST_LABELS: Record<ChecklistKey, string> = {
  offer_letter: "Conditional Offer Letter",
  reference_permission: "Permission to request references",
  reference_details: "Reference details",
  dbs_application: "DBS application",
  health_questionnaire: "Health Questionnaire",
  employment_history: "Employment History",
  right_to_work: "Right to Work",
  references_received: "References received",
  dbs_complete: "DBS complete",
  health_clearance: "Health Questionnaire outcome",
  driving: "Driving for business",
};

/** How each checklist line gets ticked (shown to admins). */
export const CHECKLIST_HOW: Record<ChecklistKey, string> = {
  offer_letter: "Ticks automatically once signed",
  reference_permission: "Ticks automatically once signed",
  reference_details: "Ticks automatically once provided",
  dbs_application: "Candidate confirms, or admin / Ucheck API",
  health_questionnaire: "Admin, or Occupational Health API",
  employment_history: "Admin checks the submission, then ticks",
  right_to_work: "Admin ticks once documents are received",
  references_received: "Ticks automatically when every reference is returned",
  dbs_complete: "Admin, or Ucheck API",
  health_clearance: "Admin, or Occupational Health API",
  driving: "Admin ticks once driving documents are provided",
};

/** Keys the inbound API (Ucheck / Occupational Health) may set. */
export const API_CHECK_KEYS: ChecklistKey[] = [
  "dbs_application",
  "dbs_complete",
  "health_questionnaire",
  "health_clearance",
];

export interface ChecklistItem {
  key: ChecklistKey;
  label: string;
  done: boolean;
  doneAt: string | null;
  by: string | null;
  status: string; // short human status, e.g. "Awaiting 2 of 3"
  applicable: boolean;
}

/** A reference counts as a real entry once the key contact details are in. */
export function isReferenceFilled(
  r: Pick<CandidateReference, "refereeName" | "refereeEmail">,
) {
  return r.refereeName.trim().length > 0 && r.refereeEmail.trim().length > 0;
}

export function missingMandatoryReferences(
  refs: CandidateReference[],
  need: { employer: boolean; personal: boolean; care: boolean } = {
    employer: true,
    personal: true,
    care: false,
  },
): string[] {
  const missing: string[] = [];
  if (need.employer && !refs.some((r) => r.kind === "employer" && isReferenceFilled(r)))
    missing.push("most recent employer");
  if (need.care && !refs.some((r) => r.kind === "care_education" && isReferenceFilled(r)))
    missing.push("health & social care / education employer");
  if (need.personal && !refs.some((r) => r.kind === "personal" && isReferenceFilled(r)))
    missing.push("personal reference");
  return missing;
}

export function computeChecklist(
  rec: CandidateRecord,
  refs: CandidateReference[],
): { items: ChecklistItem[]; done: number; total: number; percent: number } {
  const filled = refs.filter(isReferenceFilled);
  const received = filled.filter((r) => r.status === "received");

  const auto: Record<
    ChecklistKey,
    { done: boolean; at: string | null; status: string }
  > = {
    offer_letter: {
      done: !!rec.offerSignature,
      at: rec.offerSignature?.signedAt ?? null,
      status: rec.offerSignature ? "Signed" : "Awaiting signature",
    },
    reference_permission: {
      done: !!rec.referencePermission,
      at: rec.referencePermission?.signedAt ?? null,
      status: rec.referencePermission ? "Signed" : "Awaiting signature",
    },
    reference_details: {
      done:
        !!rec.referencesSubmittedAt &&
        missingMandatoryReferences(refs).length === 0,
      at: rec.referencesSubmittedAt,
      status: rec.referencesSubmittedAt
        ? `${filled.length} provided`
        : "Not provided yet",
    },
    dbs_application: {
      done: !!rec.dbsSubmittedAt,
      at: rec.dbsSubmittedAt,
      status: rec.dbsSubmittedAt ? "Application completed" : "Not started",
    },
    health_questionnaire: {
      done: false,
      at: null,
      status: "Awaiting Occupational Health",
    },
    employment_history: {
      done: false,
      at: null,
      status: rec.employmentSubmittedAt
        ? "Submitted — awaiting admin check"
        : "Not submitted",
    },
    right_to_work: {
      done: false,
      at: null,
      status: rec.rtwSubmittedAt
        ? "Details given — awaiting documents"
        : "Not started",
    },
    references_received: {
      done:
        filled.length > 0 &&
        received.length === filled.length &&
        !!rec.referencesSubmittedAt,
      at:
        received
          .map((r) => r.receivedAt ?? "")
          .sort()
          .at(-1) || null,
      status: filled.length
        ? `${received.length} of ${filled.length} returned`
        : "No references yet",
    },
    dbs_complete: { done: false, at: null, status: "Awaiting DBS certificate" },
    health_clearance: { done: false, at: null, status: "Awaiting outcome" },
    driving: {
      done: false,
      at: null,
      status:
        rec.drivesForBusiness === false
          ? "Not applicable"
          : rec.drivingSubmittedAt
            ? "Submitted — awaiting admin check"
            : "Not provided",
    },
  };

  const keys = Object.keys(CHECKLIST_LABELS) as ChecklistKey[];
  const items: ChecklistItem[] = keys.map((key) => {
    const mark = rec.checks[key];
    const a = auto[key];
    // A manual tick/untick by an admin (or the API) always wins.
    const done = mark ? mark.done : a.done;
    return {
      key,
      label: CHECKLIST_LABELS[key],
      done,
      doneAt: mark ? mark.at : a.at,
      by: mark ? mark.by : a.done ? "Automatic" : null,
      status: done ? "Complete" : a.status,
      applicable: key === "driving" ? rec.drivesForBusiness === true : true,
    };
  });

  const counted = items.filter((i) => i.applicable);
  const done = counted.filter((i) => i.done).length;
  return {
    items,
    done,
    total: counted.length,
    percent: counted.length ? Math.round((done / counted.length) * 100) : 0,
  };
}

/* ───────────────────────── Employment gaps ────────────────────────── */

const monthIndex = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return y * 12 + (m - 1);
};
const monthString = (i: number) =>
  `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym || "—";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

/**
 * Find uncovered months between leaving education and now. Any gap of one
 * full month or more needs an explanation.
 */
export function findGaps(
  leftEducation: string,
  entries: EmploymentEntry[],
): { from: string; to: string }[] {
  if (!/^\d{4}-\d{2}$/.test(leftEducation)) return [];
  const now = monthIndex(currentMonth());
  const spans = entries
    .filter((e) => /^\d{4}-\d{2}$/.test(e.startMonth))
    .map((e) => ({
      s: monthIndex(e.startMonth),
      e: /^\d{4}-\d{2}$/.test(e.endMonth) ? monthIndex(e.endMonth) : now,
    }))
    .sort((a, b) => a.s - b.s);

  const gaps: { from: string; to: string }[] = [];
  // `cursor` is the last month accounted for. Starting a job the month after
  // leaving the previous one is not a gap.
  let cursor = monthIndex(leftEducation);
  for (const span of spans) {
    if (span.s - 1 >= cursor + 1) {
      gaps.push({ from: monthString(cursor + 1), to: monthString(span.s - 1) });
    }
    cursor = Math.max(cursor, span.e);
  }
  if (now - 1 >= cursor + 1) {
    gaps.push({ from: monthString(cursor + 1), to: monthString(now - 1) });
  }
  return gaps;
}

/** Validation for an employment-history submission. Returns a list of problems. */
export function validateEmploymentHistory(h: EmploymentHistory): string[] {
  const problems: string[] = [];
  if (!/^\d{4}-\d{2}$/.test(h.leftEducation))
    problems.push("Tell us when you left education or started your first job.");
  // No jobs at all is allowed (e.g. just left education) — the time since then
  // is simply reported as a gap to explain.
  h.entries.forEach((e, i) => {
    const n = `Job ${i + 1}`;
    if (!e.employer.trim()) problems.push(`${n}: add the employer's name.`);
    if (!e.jobTitle.trim()) problems.push(`${n}: add your job title.`);
    if (!/^\d{4}-\d{2}$/.test(e.startMonth))
      problems.push(`${n}: add the start month.`);
    if (e.endMonth && e.startMonth && e.endMonth < e.startMonth)
      problems.push(`${n}: the finish month is before the start month.`);
    if (e.careOrEducation && e.endMonth && !e.reasonForLeaving.trim())
      problems.push(
        `${n}: a reason for leaving is required for health & social care / education roles.`,
      );
  });
  for (const g of findGaps(h.leftEducation, h.entries)) {
    const given = h.gaps.find((x) => x.from === g.from && x.to === g.to);
    if (!given?.explanation.trim())
      problems.push(
        `Explain the gap from ${formatMonth(g.from)} to ${formatMonth(g.to)}.`,
      );
  }
  return problems;
}

/* ─────────────────────────── Offer letter ─────────────────────────── */

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Fill the offer-letter template with the candidate's details (HTML-escaped). */
export function renderOfferLetter(
  html: string,
  data: {
    fullName: string;
    department: string | null;
    roleTag: string;
    record: CandidateRecord;
    /** Date shown for {{today}}; defaults to now. */
    today?: string;
  },
): string {
  const tbc = "To be confirmed";
  const values: Record<string, string> = {
    full_name: data.fullName,
    first_name: data.fullName.split(" ")[0] ?? "",
    address: data.record.address.replace(/\n/g, ", ") || "",
    job_title: data.record.jobTitle || data.roleTag,
    department: data.department ?? "PossAbilities",
    salary: formatSalary(data.record) || tbc,
    contract_hours: /^\d+(\.\d+)?$/.test(data.record.contractHours.trim())
      ? `${data.record.contractHours.trim()} hours per week`
      : data.record.contractHours || tbc,
    start_date: formatDate(data.record.startDate) || tbc,
    today: formatDate(data.today ?? new Date().toISOString()),
  };
  return html.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) =>
    k in values ? escapeHtml(values[k]) : m,
  );
}

export const REFERENCE_KIND_LABEL: Record<ReferenceKind, string> = {
  employer: "Most recent employer",
  care_education: "Health & social care / education employer",
  personal: "Personal reference",
};

/* ───────────────────── Onboarding dashboard (steps) ─────────────────────
 * The stripped-back candidate experience: an admin picks which steps apply,
 * records dates/outcomes, and the candidate sees a tracker with "what's next".
 */

export interface StepDef {
  key: StepKey;
  title: string;
  icon: string;
  /** What it is, in plain words. */
  explained: string;
  /** What happens after the candidate has done their part. */
  expect: string;
  defaultOn: boolean;
}

export const STEP_CATALOGUE: StepDef[] = [
  {
    key: "contract",
    title: "Your contract",
    icon: "contract",
    explained: "Read your contract and sign it online. It sets out your role, pay and hours.",
    expect: "Once you've signed, a copy stays here for you to look back at.",
    defaultOn: true,
  },
  {
    key: "personal_reference",
    title: "Personal reference",
    icon: "person_check",
    explained: "Tell us about someone who knows you well (not a relative), and agree to us contacting them.",
    expect: "We email your referee a short form and chase them for you. You'll see here when it's back.",
    defaultOn: true,
  },
  {
    key: "employment_reference",
    title: "Employment references",
    icon: "work",
    explained: "Tell us about your most recent employer, and any health & social care or education employers, and agree to us contacting them.",
    expect: "We email each referee and chase them for you. You'll see here as each one comes back.",
    defaultOn: true,
  },
  {
    key: "dbs",
    title: "DBS check",
    icon: "shield_person",
    explained: "An Enhanced DBS check. You'll get an email from Ucheck to complete your application and you'll need 3 forms of ID.",
    expect: "Once it's sent off, a DBS usually takes 2 to 4 weeks. We'll show you when it was sent, when we expect it back, and when it's clear.",
    defaultOn: true,
  },
  {
    key: "right_to_work",
    title: "Right to work",
    icon: "badge",
    explained: "Show us you're allowed to work in the UK. Choose your nationality to see exactly what to bring or send.",
    expect: "Our HR team checks your documents and ticks this off.",
    defaultOn: true,
  },
  {
    key: "health",
    title: "Health questionnaire",
    icon: "health_and_safety",
    explained: "A confidential questionnaire from our Occupational Health provider, so we can put any support or adjustments in place for you.",
    expect: "It comes to you by email from Occupational Health. Your answers go to them, not to us. They just tell us when you're cleared.",
    defaultOn: true,
  },
  {
    key: "employment_history",
    title: "Employment history",
    icon: "work_history",
    explained: "Your full work history since leaving education, with any gaps explained.",
    expect: "Our HR team checks it and ticks this off.",
    defaultOn: false,
  },
  {
    key: "driving",
    title: "Driving for work",
    icon: "directions_car",
    explained: "Only if you'll drive as part of your job: vehicle checks, business insurance and a licence check code.",
    expect: "Our HR team checks your details and ticks this off.",
    defaultOn: false,
  },
];

export const STEP_KEYS = STEP_CATALOGUE.map((s) => s.key);
export const DEFAULT_STEPS: StepKey[] = STEP_CATALOGUE.filter((s) => s.defaultOn).map((s) => s.key);
export const stepDef = (k: StepKey) => STEP_CATALOGUE.find((s) => s.key === k)!;

export function activeSteps(rec: CandidateRecord): StepKey[] {
  const chosen = Array.isArray(rec.steps) ? rec.steps : DEFAULT_STEPS;
  return STEP_KEYS.filter((k) => chosen.includes(k)); // catalogue order
}

export type StepState = "action" | "waiting" | "done" | "issue";

export interface TimelinePoint {
  label: string;
  date: string | null; // ISO or YYYY-MM-DD
  done: boolean;
  future?: boolean; // an expected date, not something that has happened
}

export interface StepView {
  key: StepKey;
  title: string;
  icon: string;
  explained: string;
  expect: string;
  state: StepState;
  status: string; // one short line
  href: string | null; // where the candidate does their part
  actionLabel: string | null;
  timeline: TimelinePoint[];
  note: string | null;
}

/** References the candidate has to provide, given their steps and answers. */
export function referenceNeeds(rec: CandidateRecord) {
  const steps = activeSteps(rec);
  return {
    personal: steps.includes("personal_reference"),
    employer: steps.includes("employment_reference"),
    care: steps.includes("employment_reference") && rec.workedInCare === true,
  };
}

export function computeSteps(rec: CandidateRecord, refs: CandidateReference[]) {
  const filled = refs.filter(isReferenceFilled);
  const check = (k: ChecklistKey) => rec.checks[k]?.done === true;
  const views: StepView[] = activeSteps(rec).map((key) => {
    const def = stepDef(key);
    const sp = rec.stepProgress[key] ?? {};
    const base: StepView = {
      key,
      title: def.title,
      icon: def.icon,
      explained: def.explained,
      expect: def.expect,
      state: "waiting",
      status: "",
      href: null,
      actionLabel: null,
      timeline: [],
      note: sp.note?.trim() || null,
    };
    const adminDone = !!sp.completedAt && sp.outcome !== "not_clear";
    const issue = sp.outcome === "not_clear";

    const refStep = (kinds: ReferenceKind[], label: string): StepView => {
      const mine = filled.filter((r) => kinds.includes(r.kind));
      const sent = mine.filter((r) => r.status !== "draft");
      const back = mine.filter((r) => r.status === "received");
      const needAnswers =
        key === "employment_reference" &&
        (rec.workedInCare === null || rec.workedWithVulnerable === null);
      const missing = missingMandatoryReferences(refs, {
        personal: key === "personal_reference",
        employer: key === "employment_reference",
        care: key === "employment_reference" && rec.workedInCare === true,
      });
      const timeline: TimelinePoint[] = mine.map((r) => ({
        label: `${r.refereeName}${r.organisation ? `, ${r.organisation}` : ""}: ${
          r.status === "received" ? "reference back" : r.status === "requested" ? "request sent" : "not sent yet"
        }`,
        date: r.receivedAt ?? r.requestedAt,
        done: r.status === "received",
      }));
      if (adminDone || (sent.length > 0 && back.length === sent.length && missing.length === 0))
        return { ...base, state: "done", status: `${label} back`, timeline };
      if (needAnswers || missing.length > 0 || !rec.referencePermission || sent.length === 0)
        return {
          ...base,
          state: "action",
          status: needAnswers
            ? "Answer two quick questions and add your referees"
            : !rec.referencePermission
              ? "Add your referees and agree to us contacting them"
              : `Add your ${missing.join(" and ") || "referees"}`,
          href: "/onboarding/references",
          actionLabel: "Add referees",
          timeline,
        };
      return {
        ...base,
        state: "waiting",
        status: `${back.length} of ${sent.length} back. We're chasing the rest for you.`,
        timeline,
      };
    };

    switch (key) {
      case "contract": {
        const signed = rec.offerSignature;
        return signed
          ? { ...base, state: "done", status: "Signed", href: "/offer", actionLabel: "View contract", timeline: [{ label: "You signed your contract", date: signed.signedAt, done: true }] }
          : { ...base, state: "action", status: "Ready for you to sign", href: "/offer", actionLabel: "Read & sign" };
      }
      case "personal_reference":
        return refStep(["personal"], "Reference");
      case "employment_reference":
        return refStep(["employer", "care_education"], "References");
      case "dbs": {
        const timeline: TimelinePoint[] = [
          { label: "You completed your application", date: rec.dbsSubmittedAt, done: !!rec.dbsSubmittedAt },
          { label: "Sent off", date: sp.sentAt ?? null, done: !!sp.sentAt },
          { label: "Expected back", date: sp.expectedAt ?? null, done: !!sp.completedAt, future: !sp.completedAt },
          { label: sp.outcome === "clear" ? "Back and clear" : "Back", date: sp.completedAt ?? null, done: !!sp.completedAt },
        ];
        if (issue) return { ...base, state: "issue", status: "Back. We'll be in touch to talk it through.", timeline };
        if (adminDone || check("dbs_complete")) return { ...base, state: "done", status: "Back and clear", timeline };
        if (sp.sentAt)
          return { ...base, state: "waiting", status: sp.expectedAt ? `Sent off. Expected back around ${formatDate(sp.expectedAt)}.` : "Sent off. We'll let you know when it's back.", timeline };
        if (!rec.dbsSubmittedAt)
          return { ...base, state: "action", status: "Complete your Ucheck application", href: "/onboarding/dbs", actionLabel: "What to do", timeline };
        return { ...base, state: "waiting", status: "Application received. We'll send it off shortly.", timeline };
      }
      case "right_to_work": {
        const timeline: TimelinePoint[] = [
          { label: "You gave your details", date: rec.rtwSubmittedAt, done: !!rec.rtwSubmittedAt },
          { label: "Documents checked", date: sp.completedAt ?? rec.checks.right_to_work?.at ?? null, done: adminDone || check("right_to_work") },
        ];
        if (adminDone || check("right_to_work")) return { ...base, state: "done", status: "Checked", href: "/onboarding/right-to-work", actionLabel: "View", timeline };
        if (!rec.rtwSubmittedAt) return { ...base, state: "action", status: "Tell us your nationality to see what's needed", href: "/onboarding/right-to-work", actionLabel: "Start", timeline };
        return { ...base, state: "waiting", status: "With our HR team to check", href: "/onboarding/right-to-work", actionLabel: "View", timeline };
      }
      case "health": {
        const timeline: TimelinePoint[] = [
          { label: "Sent to you by Occupational Health", date: sp.sentAt ?? null, done: !!sp.sentAt },
          { label: "You completed it", date: rec.healthCompletedAt, done: !!rec.healthCompletedAt },
          { label: "Cleared", date: sp.completedAt ?? null, done: adminDone },
        ];
        if (issue) return { ...base, state: "issue", status: "Occupational Health will be in touch.", timeline };
        if (adminDone || check("health_clearance")) return { ...base, state: "done", status: "Cleared", timeline };
        if (rec.healthCompletedAt) return { ...base, state: "waiting", status: "With Occupational Health", timeline };
        if (sp.sentAt) return { ...base, state: "action", status: "Check your email from Occupational Health", actionLabel: "I've completed it", timeline };
        return { ...base, state: "waiting", status: "We'll ask Occupational Health to send it to you", timeline };
      }
      case "employment_history": {
        if (adminDone || check("employment_history")) return { ...base, state: "done", status: "Checked", href: "/onboarding/employment-history", actionLabel: "View" };
        if (!rec.employmentSubmittedAt) return { ...base, state: "action", status: "Not filled in yet", href: "/onboarding/employment-history", actionLabel: "Start" };
        return { ...base, state: "waiting", status: "With our HR team to check", href: "/onboarding/employment-history", actionLabel: "View" };
      }
      case "driving": {
        if (adminDone || check("driving")) return { ...base, state: "done", status: "Checked", href: "/onboarding/driving", actionLabel: "View" };
        if (!rec.drivingSubmittedAt) return { ...base, state: "action", status: "Not filled in yet", href: "/onboarding/driving", actionLabel: "Start" };
        return { ...base, state: "waiting", status: "With our HR team to check", href: "/onboarding/driving", actionLabel: "View" };
      }
    }
  });

  const done = views.filter((v) => v.state === "done").length;
  const total = views.length;
  return {
    steps: views,
    done,
    total,
    percent: total ? Math.round((done / total) * 100) : 0,
    allDone: total > 0 && done === total,
    next: views.find((v) => v.state === "action") ?? null,
    waiting: views.filter((v) => v.state === "waiting"),
  };
}

/* ─────────────────────────── Pay & contract ─────────────────────────── */

export function formatSalary(rec: Pick<CandidateRecord, "salary" | "salaryType" | "salaryAmount">): string {
  const n = Number(String(rec.salaryAmount ?? "").replace(/[£,\s]/g, ""));
  if (rec.salaryType && Number.isFinite(n) && n > 0) {
    const money = n.toLocaleString("en-GB", {
      style: "currency",
      currency: "GBP",
      minimumFractionDigits: rec.salaryType === "hourly" || !Number.isInteger(n) ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return rec.salaryType === "hourly" ? `${money} per hour` : `${money} per year`;
  }
  return rec.salary ?? "";
}

/**
 * Make admin-written HTML (contract templates) safe to show. Allowlist, not
 * blocklist: the output is rebuilt from scratch with only plain formatting
 * tags and no attributes, except a checked href on links. Anything else
 * (scripts, event handlers, styles, embeds) is dropped; stray "<" and ">"
 * become text.
 */
const SAFE_TAGS = new Set([
  "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
  "strong", "b", "em", "i", "u", "s", "small", "sub", "sup", "blockquote",
  "span", "div", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "a",
]);
const VOID_TAGS = new Set(["br", "hr"]);
const escText = (t: string) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;");

function safeHref(attrs: string): string | null {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
  const raw = (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim();
  if (!raw || /[\u0000-\u001f\s]/.test(raw)) return null;
  if (!/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(raw)) return null;
  return raw.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function sanitizeHtml(html: string): string {
  const tag = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^<>]*)>/g;
  let out = "";
  let last = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    out += escText(html.slice(last, m.index));
    last = tag.lastIndex;
    const [, closing, rawName, attrs = ""] = m;
    const name = rawName?.toLowerCase();
    if (!name || !SAFE_TAGS.has(name)) continue; // comments and unknown tags vanish
    if (closing) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
    } else if (name === "a") {
      const href = safeHref(attrs);
      out += href ? `<a href="${href}" rel="noopener noreferrer">` : "<a>";
    } else {
      out += `<${name}>`;
    }
  }
  return out + escText(html.slice(last));
}

/** The contract this person signs: their tailored one, or the generic template. */
export function renderContract(
  templateHtml: string,
  data: { fullName: string; department: string | null; roleTag: string; record: CandidateRecord; today?: string },
): string {
  const source = data.record.contractHtml?.trim() ? data.record.contractHtml : templateHtml;
  return sanitizeHtml(renderOfferLetter(source, data));
}

/** True if `iso` is within the last `days` days. */
export function isWithinDays(iso: string, days: number): boolean {
  return Date.now() - new Date(iso).getTime() < days * 86_400_000;
}
