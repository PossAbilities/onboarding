/**
 * Data retention (agreed by Ryan Bott, 10 Dec 2026, recorded in the Digital
 * Hub app register):
 *   - someone who has left PossAbilities: deleted 12 months after their leaving date
 *   - an applicant who wasn't hired: deleted 6 months after that decision
 *
 * An admin marks the person on their page (Admin → Starters → person). The
 * mark lives in profiles.metadata.retention, which only the server or an admin
 * can change (migration 0013's guard). The daily housekeeping job then deletes
 * everyone whose date has passed, exactly as the Delete button does: profile
 * photos from storage, then the sign-in account, which cascades to the
 * profile, onboarding record, references, signatures, documents and logins.
 * Admins are never deleted automatically.
 */
import { isSupabaseConfigured } from "./config";

export type RetentionKind = "left" | "not_hired";

export interface RetentionMark {
  kind: RetentionKind;
  /** The leaving / decision date, YYYY-MM-DD. */
  on: string;
  /** Admin who set it. */
  by?: string;
}

export const KEEP_MONTHS: Record<RetentionKind, number> = { left: 12, not_hired: 6 };

export const RETENTION_LABEL: Record<RetentionKind, string> = {
  left: "Left PossAbilities",
  not_hired: "Not hired",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function readRetentionMark(metadata: any): RetentionMark | null {
  const r = metadata?.retention;
  if (!r || (r.kind !== "left" && r.kind !== "not_hired")) return null;
  if (typeof r.on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.on)) return null;
  return { kind: r.kind, on: r.on, by: typeof r.by === "string" ? r.by : undefined };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** The day this person's data will be deleted (YYYY-MM-DD). */
export function deleteOn(mark: RetentionMark): string {
  const d = new Date(`${mark.on}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + KEEP_MONTHS[mark.kind]);
  return d.toISOString().slice(0, 10);
}

export function isDue(mark: RetentionMark, now = new Date()): boolean {
  return deleteOn(mark) <= now.toISOString().slice(0, 10);
}

/**
 * Delete everyone whose retention date has passed. Returns how many were
 * deleted. Safe to run repeatedly.
 */
export async function purgeDueLeavers(now = new Date()): Promise<{ deleted: number; errors: string[] }> {
  const errors: string[] = [];
  if (!isSupabaseConfigured) return { deleted: 0, errors };
  const { createSupabaseAdminClient } = await import("./supabase/admin");
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, is_admin, metadata")
    .not("metadata->retention", "is", null);
  if (error) return { deleted: 0, errors: [error.message] };

  const { PHOTO_BUCKET, profilePhotoFolder } = await import("./profile-photo");
  let deleted = 0;
  for (const row of data ?? []) {
    const mark = readRetentionMark(row.metadata);
    if (!mark || row.is_admin || !isDue(mark, now)) continue;
    try {
      const folder = profilePhotoFolder(row.id);
      const { data: files } = await admin.storage.from(PHOTO_BUCKET).list(folder);
      if (files?.length) {
        await admin.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
      }
      const { error: delErr } = await admin.auth.admin.deleteUser(row.id);
      if (delErr) throw new Error(delErr.message);
      deleted++;
      console.info(`[retention] deleted ${row.id} (${mark.kind} on ${mark.on})`);
    } catch (e) {
      errors.push(`${row.id}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }
  return { deleted, errors };
}

/**
 * Daily housekeeping that needs no emails: expired credential-vault entries
 * and people past their retention date. Called by /api/cron/reminders and by
 * the in-process daily timer (src/instrumentation.ts), because on Ryan's Cloud
 * there is no Netlify scheduler any more.
 */
export async function runHousekeeping(): Promise<{ purgedCredentials: number; retention: { deleted: number; errors: string[] } }> {
  let purgedCredentials = 0;
  try {
    const { purgeExpiredCredentials } = await import("./data");
    purgedCredentials = await purgeExpiredCredentials();
  } catch {
    /* best-effort */
  }
  let retention: { deleted: number; errors: string[] } = { deleted: 0, errors: [] };
  try {
    retention = await purgeDueLeavers();
  } catch (e) {
    retention.errors.push(e instanceof Error ? e.message : "failed");
  }
  return { purgedCredentials, retention };
}
