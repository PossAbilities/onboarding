import "server-only";
import { randomUUID } from "node:crypto";
import { siteUrl } from "./config";
import { sendEmail } from "./mailer";
import { getCandidateRecord, getProfileById, updateCandidateRecord } from "./recruitment-data";
import type { CandidateUpdate, StepKey } from "./recruitment";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Branded "something has changed" email. Deliberately says only WHICH step
 * changed, never the detail (e.g. a DBS outcome): the candidate signs in,
 * with two-step sign-in, to see it.
 */
function updateEmailHtml(firstName: string, headline: string, lead: string, cta: string): string {
  const url = `${siteUrl}/login`;
  return `<!doctype html>
<html>
  <body style="margin:0;background:#f6f3f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b1f;">
    <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
      <div style="background:#48065a;border-radius:16px 16px 0 0;padding:24px 28px;">
        <span style="font-size:22px;font-weight:800;color:#ffffff;">Poss<span style="color:#ec008c;">Abilities</span></span>
      </div>
      <div style="background:#ffffff;border-radius:0 0 16px 16px;padding:28px;">
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#48065a;">${esc(headline)}</h1>
        <p style="margin:0 0 4px;font-size:15px;">Hi ${esc(firstName)},</p>
        <p style="margin:8px 0 20px;font-size:15px;line-height:1.5;color:#49454f;">${esc(lead)}</p>
        <a href="${url}" style="display:inline-block;background:#ec008c;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:12px;">${esc(cta)} →</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#79747e;">You don't need to reply or ring us. Everything about your onboarding is kept up to date on your dashboard.</p>
        <p style="margin:16px 0 0;font-size:12px;color:#aaa;">PossAbilities CIC · Live the life you choose</p>
      </div>
    </div>
  </body>
</html>`;
}

/**
 * Add an update to the candidate's dashboard feed and (optionally) email them.
 * Returns a short message for the admin.
 */
export async function postCandidateUpdate(
  userId: string,
  update: { title: string; body: string; step?: StepKey | "start" },
  opts: { email: boolean; emailSubject?: string; emailHeadline?: string; emailLead?: string },
): Promise<string> {
  const rec = await getCandidateRecord(userId);
  const entry: CandidateUpdate = { id: randomUUID(), at: new Date().toISOString(), ...update };
  const updates = [entry, ...(rec?.updates ?? [])].slice(0, 50);
  await updateCandidateRecord(userId, { updates });

  if (!opts.email) return "Update saved. No email sent.";
  const profile = await getProfileById(userId);
  if (!profile?.email) return "Update saved, but there's no email address to send to.";
  const first = profile.fullName.split(" ")[0] || "there";
  const res = await sendEmail({
    to: profile.email,
    subject: opts.emailSubject ?? "There's an update on your PossAbilities onboarding",
    html: updateEmailHtml(
      first,
      opts.emailHeadline ?? "There's an update on your onboarding",
      opts.emailLead ?? `Something has changed on your onboarding: ${update.title}. Sign in to your dashboard to see the details.`,
      "See my dashboard",
    ),
  });
  return res.ok ? "Update saved and emailed to the candidate." : `Update saved, but the email failed (${res.error}).`;
}
