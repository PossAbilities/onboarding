"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import {
  bulkInvite,
  createEmailTemplate,
  createModule,
  deleteCollectionItem,
  deleteEmailTemplate,
  deleteModule,
  createDocument,
  deleteDocument,
  getAdmins,
  inviteAdmin,
  inviteStarter,
  revokeAdmin,
  reorderCollection,
  reorderModules,
  saveCollectionItem,
  saveDocument,
  saveEmailTemplate,
  saveDepartments,
  saveModule,
  saveOffices,
  saveRoles,
  updateStarter,
  type CollectionName,
} from "@/lib/data";
import {
  createIntegration,
  deleteIntegration,
  saveIntegration,
  testIntegration,
} from "@/lib/integrations";
import { isReservedHeaderKey, sampleDataFor } from "@/lib/integration-events";
import { findInvalidLinkField, findUnsafeUrl, isSafeImageUrl } from "@/lib/safe-url";
import { createApiKey, revokeApiKey } from "@/lib/inbound";
import type {
  ApiKey,
  EmailTemplate,
  Integration,
  Module,
  SignDocument,
} from "@/lib/types";

export type InviteState =
  | { ok: boolean; message: string }
  | undefined;

/** Invite a brand-new admin, or promote an existing user to admin. */
export async function inviteAdminAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const admin = await requireAdmin();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleTag = String(formData.get("roleTag") ?? "").trim() || "Administrator";

  if (!fullName || !email) {
    return { ok: false, message: "Name and email are required." };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, message: "Please enter a valid email address." };
  }

  const res = await inviteAdmin(admin.id, { email, fullName, roleTag });
  revalidatePath("/admin/admins");
  revalidatePath("/admin/starters");
  return res;
}

/**
 * Remove someone's admin access. Refuses to remove your own access or the very
 * last admin, so the platform can never be locked out.
 */
export async function revokeAdminAction(
  userId: string,
): Promise<{ ok: boolean; message: string }> {
  const admin = await requireAdmin();
  if (userId === admin.id) {
    return { ok: false, message: "You can't remove your own admin access." };
  }
  const admins = await getAdmins();
  if (admins.length <= 1) {
    return { ok: false, message: "There must be at least one admin." };
  }
  const res = await revokeAdmin(userId);
  revalidatePath("/admin/admins");
  revalidatePath("/admin/starters");
  return res;
}

export async function inviteStarterAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const admin = await requireAdmin();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleTag = String(formData.get("roleTag") ?? "New Starter");
  const department = String(formData.get("department") ?? "").trim() || null;
  const managerId = String(formData.get("managerId") ?? "").trim() || null;
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const { STEP_KEYS } = await import("@/lib/recruitment");
  const steps = STEP_KEYS.filter((k) => formData.getAll("steps").map(String).includes(k));
  const salaryType = field("salaryType") === "annual" || field("salaryType") === "hourly"
    ? (field("salaryType") as "annual" | "hourly")
    : "";
  const salaryAmount = field("salaryAmount").replace(/[£,\s]/g, "");
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(field("startDate")) ? field("startDate") : "";

  if (!fullName || !email) {
    return { ok: false, message: "Name and email are required." };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, message: "Please enter a valid email address." };
  }
  if (salaryAmount && !/^\d{1,7}(\.\d{1,2})?$/.test(salaryAmount)) {
    return { ok: false, message: "Enter the pay as a number, e.g. 24500 or 12.60." };
  }
  if (salaryAmount && !salaryType) {
    return { ok: false, message: "Choose whether the pay is annual or per hour." };
  }

  const res = await inviteStarter(admin.id, {
    email,
    fullName,
    roleTag,
    department,
    managerId,
    candidate: {
      address: field("address").slice(0, 500),
      jobTitle: roleTag,
      salaryType,
      salaryAmount,
      contractHours: field("contractHours").slice(0, 120),
      startDate,
      steps,
    },
  });
  if (res.ok) {
    const { dispatchEvent } = await import("@/lib/integrations");
    const { getManagerById } = await import("@/lib/data");
    const manager = managerId ? await getManagerById(managerId) : undefined;
    await dispatchEvent("starter.invited", {
      full_name: fullName,
      first_name: fullName.split(" ")[0] ?? "",
      email,
      role: roleTag,
      department: department ?? "",
      manager_name: manager?.name ?? "",
      starter_id: email,
      invited_by: admin.fullName,
    });
  }
  revalidatePath("/admin/starters");
  revalidatePath("/admin");
  return res;
}

/** Reassign a starter's department / manager / role. */
export async function updateStarterAction(
  id: string,
  patch: { department: string | null; managerId: string | null; roleTag: string },
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await updateStarter(id, patch);
  revalidatePath("/admin/starters");
  revalidatePath("/journey");
  revalidatePath("/modules", "layout");
  return { ok: true, message: "Starter updated." };
}

function revalidateContent() {
  revalidatePath("/admin/content");
  revalidatePath("/journey");
  revalidatePath("/milestones");
  revalidatePath("/admin");
  revalidatePath("/modules", "layout");
}

/** Save a full module (all fields incl. content blocks). */
export async function saveModuleAction(
  mod: Module,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!mod?.id) return { ok: false, message: "Missing module id." };
  if (!mod.title?.trim()) return { ok: false, message: "A title is required." };
  if (!mod.slug?.trim()) return { ok: false, message: "A URL slug is required." };

  // Block script-capable URLs (javascript:, data:text/html…) anywhere in the
  // module, including gallery image URLs inside content blocks.
  const unsafe = findUnsafeUrl({ heroMediaUrl: mod.heroMediaUrl, content: mod.content });
  if (unsafe) {
    return { ok: false, message: `That link isn't allowed (${unsafe}). Use an https:// address.` };
  }
  const blocks = Array.isArray(mod.content) ? mod.content : [];
  for (const block of blocks) {
    const images = (block as { images?: unknown }).images;
    if (Array.isArray(images) && images.some((u) => typeof u !== "string" || !isSafeImageUrl(u))) {
      return { ok: false, message: "Gallery images must be https:// addresses or uploads." };
    }
  }

  // Normalise the slug to be URL-safe.
  const slug = mod.slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  await saveModule({
    ...mod,
    slug: slug || mod.id,
    estMinutes: Number(mod.estMinutes) || 1,
    rewardXp: Number(mod.rewardXp) || 0,
    content: Array.isArray(mod.content) ? mod.content : [],
  });
  revalidateContent();
  return { ok: true, message: "Saved. Changes are live on every journey." };
}

export async function createModuleAction(): Promise<{ module: Module }> {
  await requireAdmin();
  const created = await createModule();
  revalidateContent();
  return { module: created };
}

export async function deleteModuleAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await deleteModule(id);
  revalidateContent();
  return { ok: true, message: "Mission deleted." };
}

export async function reorderModulesAction(orderedIds: string[]): Promise<void> {
  await requireAdmin();
  await reorderModules(orderedIds);
  revalidateContent();
}

/* ───────────────── Content Library (directors / benefits / pets / … ) ───── */

function revalidateLibrary() {
  revalidatePath("/admin/library");
  revalidatePath("/journey");
  revalidatePath("/badges");
  revalidatePath("/modules", "layout");
}

export async function saveCollectionItemAction(
  name: CollectionName,
  item: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!item?.id) return { ok: false, message: "Missing item id." };
  // Link fields (calendarUrl, photoUrl, videoUrl…) must be web links or
  // uploads, never javascript:/data: payloads.
  const badField = findInvalidLinkField(item) ?? findUnsafeUrl(item);
  if (badField) {
    return { ok: false, message: `That link isn't allowed (${badField}). Use an https:// address.` };
  }
  await saveCollectionItem(name, item);
  revalidateLibrary();
  return { ok: true, message: "Saved." };
}

export async function deleteCollectionItemAction(
  name: CollectionName,
  id: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await deleteCollectionItem(name, id);
  revalidateLibrary();
  return { ok: true, message: "Deleted." };
}

export async function reorderCollectionAction(
  name: CollectionName,
  ids: string[],
): Promise<void> {
  await requireAdmin();
  await reorderCollection(name, ids);
  revalidateLibrary();
}

/* ───────────────────────── Email templates ───────────────────────── */

export async function saveEmailTemplateAction(
  t: EmailTemplate,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!t?.id) return { ok: false, message: "Missing template id." };
  if (!t.name?.trim()) return { ok: false, message: "Give the template a name." };
  if (!t.subject?.trim()) return { ok: false, message: "A subject line is required." };
  await saveEmailTemplate(t);
  revalidatePath("/admin/emails");
  return { ok: true, message: "Email template saved." };
}

export async function createEmailTemplateAction(): Promise<{
  template: EmailTemplate;
}> {
  await requireAdmin();
  const template = await createEmailTemplate();
  revalidatePath("/admin/emails");
  return { template };
}

export async function deleteEmailTemplateAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await deleteEmailTemplate(id);
  revalidatePath("/admin/emails");
  return { ok: true, message: "Template deleted." };
}

/** Send a one-off test of a template (using sample data) to an address. */
export async function sendTestEmailAction(
  template: EmailTemplate,
  to: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  const { isEmailConfigured, sendTestEmail } = await import("@/lib/mailer");
  if (!isEmailConfigured) {
    return {
      ok: false,
      message: "Email sending isn't configured yet — add RESEND_API_KEY.",
    };
  }
  const res = await sendTestEmail(template, to);
  return res.ok
    ? { ok: true, message: `Test sent to ${to}.` }
    : { ok: false, message: res.error ?? "Send failed." };
}

/* ───────────────────── Documents (e-signing) ─────────────────────── */

function revalidateDocs() {
  revalidatePath("/admin/documents");
  revalidatePath("/documents");
}

export async function saveDocumentAction(
  doc: SignDocument,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!doc?.id) return { ok: false, message: "Missing document id." };
  if (!doc.title?.trim()) return { ok: false, message: "Give the document a title." };
  await saveDocument(doc);
  revalidateDocs();
  return { ok: true, message: "Document saved." };
}

export async function createDocumentAction(): Promise<{ document: SignDocument }> {
  await requireAdmin();
  const document = await createDocument();
  revalidateDocs();
  return { document };
}

export async function deleteDocumentAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await deleteDocument(id);
  revalidateDocs();
  return { ok: true, message: "Document deleted." };
}

export async function saveOfficesAction(
  list: string[],
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await saveOffices(list);
  revalidatePath("/admin/settings");
  revalidatePath("/modules", "layout");
  return { ok: true, message: "Offices saved." };
}

export async function saveRolesAction(
  list: string[],
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await saveRoles(list);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/starters");
  return { ok: true, message: "Job roles saved." };
}

export async function saveDepartmentsAction(
  list: string[],
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await saveDepartments(list);
  revalidatePath("/admin/settings");
  revalidatePath("/admin/starters");
  return { ok: true, message: "Departments saved." };
}

/* ───────────────────── Inbound API keys ──────────────────────────── */

export async function createApiKeyAction(name: string): Promise<{ key: ApiKey }> {
  await requireAdmin();
  const key = await createApiKey(name);
  revalidatePath("/admin/integrations");
  return { key };
}

export async function revokeApiKeyAction(
  id: string,
): Promise<{ ok: boolean }> {
  await requireAdmin();
  await revokeApiKey(id);
  revalidatePath("/admin/integrations");
  return { ok: true };
}

/* ───────────────────────── Integrations ──────────────────────────── */

export async function saveIntegrationAction(
  integration: Integration,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (!integration?.id) return { ok: false, message: "Missing id." };
  if (!integration.name?.trim()) return { ok: false, message: "Give it a name." };
  // Must match webhook-guard.ts, which only ever sends to https:// endpoints.
  if (!/^https:\/\//.test(integration.url)) {
    return { ok: false, message: "Enter a valid https:// URL." };
  }
  const reservedHeader = (integration.headers ?? []).find((h) =>
    isReservedHeaderKey(h.key),
  );
  if (reservedHeader) {
    return { ok: false, message: `"${reservedHeader.key}" isn't a valid header name.` };
  }
  await saveIntegration(integration);
  revalidatePath("/admin/integrations");
  return { ok: true, message: "Integration saved." };
}

export async function createIntegrationAction(): Promise<{
  integration: Integration;
}> {
  await requireAdmin();
  const integration = await createIntegration();
  revalidatePath("/admin/integrations");
  return { integration };
}

export async function deleteIntegrationAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  await deleteIntegration(id);
  revalidatePath("/admin/integrations");
  return { ok: true, message: "Integration deleted." };
}

/** Fire one integration with sample data and report the response. */
export async function testIntegrationAction(
  integration: Integration,
): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
  await requireAdmin();
  const res = await testIntegration(integration, sampleDataFor(integration.event));
  revalidatePath("/admin/integrations");
  return res;
}

/** Manually run the stalled-starter reminder job (same logic as the cron). */
export async function sendRemindersAction(): Promise<{
  ok: boolean;
  message: string;
}> {
  await requireAdmin();
  const { sendStalledReminders } = await import("@/lib/mailer");
  const res = await sendStalledReminders();
  return { ok: res.ok, message: res.message };
}

/** Bulk import from pasted CSV: `name,email,role` per line (header optional). */
export async function bulkInviteAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const admin = await requireAdmin();
  const raw = String(formData.get("csv") ?? "").trim();
  if (!raw) return { ok: false, message: "Paste some rows first." };

  const rows = raw
    .split(/\r?\n/)
    .map((line) => line.split(/[,\t]/).map((c) => c.trim()))
    .filter((cols) => cols.length >= 2 && cols[1] && cols[1].includes("@"))
    .map((cols) => ({
      fullName: cols[0],
      email: cols[1].toLowerCase(),
      roleTag: cols[2] || "New Starter",
    }));

  if (rows.length === 0) {
    return {
      ok: false,
      message: "No valid rows found. Use: Full Name, email@domain, Role",
    };
  }

  const res = await bulkInvite(admin.id, rows);
  revalidatePath("/admin/starters");
  revalidatePath("/admin");
  return {
    ok: true,
    message: `Invited ${res.invited} starter${res.invited === 1 ? "" : "s"}${
      res.skipped ? `, skipped ${res.skipped} (already invited)` : ""
    }.`,
  };
}

/**
 * Remove someone's authenticator app (e.g. lost or replaced phone). Next time
 * they sign in with their password they'll be asked to set one up again.
 * Admins can't reset their own, so nobody can quietly drop their own 2FA.
 */
export async function resetTwoFactorAction(
  userId: string,
): Promise<{ ok: boolean; message: string }> {
  const me = await requireAdmin();
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return { ok: false, message: "Unknown user." };
  }
  if (userId === me.id) {
    return { ok: false, message: "Ask another admin to reset your own two-step sign-in." };
  }
  const { isSupabaseConfigured } = await import("@/lib/config");
  if (!isSupabaseConfigured) return { ok: true, message: "Demo mode: nothing to reset." };

  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
  if (error) return { ok: false, message: error.message };
  for (const f of data?.factors ?? []) {
    const { error: delErr } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (delErr) return { ok: false, message: delErr.message };
  }
  console.info(`2FA reset for ${userId} by admin ${me.id}`);
  return {
    ok: true,
    message: data?.factors?.length
      ? "Two-step sign-in reset. They'll set it up again next time they sign in."
      : "They hadn't set up two-step sign-in yet.",
  };
}

/**
 * Permanently delete a starter: their sign-in account, and with it (via
 * on-delete-cascade) their profile, onboarding record, references, signatures,
 * notifications and logins. Their profile photos are removed from storage too.
 */
export async function deleteStarterAction(
  userId: string,
): Promise<{ ok: boolean; message: string }> {
  const me = await requireAdmin();
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return { ok: false, message: "Unknown user." };
  }
  if (userId === me.id) return { ok: false, message: "You can't delete yourself." };
  const { isSupabaseConfigured } = await import("@/lib/config");
  if (!isSupabaseConfigured) return { ok: false, message: "Demo mode: nothing to delete." };

  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const admin = createSupabaseAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle();
  if (!target) return { ok: false, message: "That person no longer exists." };
  if (target.is_admin) {
    return { ok: false, message: "This person is an admin. Remove their admin access first (Admin Users)." };
  }

  // Photos first: once the account is gone nothing else points at them.
  const { PHOTO_BUCKET, profilePhotoFolder } = await import("@/lib/profile-photo");
  const folder = profilePhotoFolder(userId);
  const { data: files } = await admin.storage.from(PHOTO_BUCKET).list(folder);
  if (files?.length) {
    await admin.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, message: error.message };
  console.info(`Starter ${userId} deleted by admin ${me.id}`);
  revalidatePath("/admin/starters");
  revalidatePath("/admin");
  return { ok: true, message: "Deleted." };
}

/** Email a starter a fresh sign-in link (e.g. their invite link expired or was used). */
export async function resendInviteAction(
  userId: string,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return { ok: false, message: "Unknown user." };
  }
  const { isSupabaseConfigured } = await import("@/lib/config");
  if (!isSupabaseConfigured) return { ok: false, message: "Demo mode: no email sent." };
  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const { data: p } = await createSupabaseAdminClient()
    .from("profiles")
    .select("email, full_name, role_tag, is_admin")
    .eq("id", userId)
    .maybeSingle();
  if (!p?.email) return { ok: false, message: "That person no longer exists." };
  const { sendInviteEmail } = await import("@/lib/invites");
  const res = await sendInviteEmail({
    email: p.email,
    fullName: p.full_name ?? p.email,
    metadata: { full_name: p.full_name, role_tag: p.role_tag },
    isAdmin: p.is_admin ?? false,
  });
  return { ok: res.ok, message: res.ok ? `New invite emailed to ${p.email}.` : res.message };
}

/**
 * Data retention: mark someone as having left (deleted 12 months later) or
 * as not hired (deleted 6 months later), or clear the mark. The daily
 * housekeeping job does the deleting (src/lib/retention.ts).
 */
export async function setRetentionMarkAction(
  userId: string,
  kind: "left" | "not_hired" | null,
  on?: string,
): Promise<{ ok: boolean; message: string }> {
  const me = await requireAdmin();
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return { ok: false, message: "Unknown user." };
  }
  if (kind !== null && kind !== "left" && kind !== "not_hired") {
    return { ok: false, message: "Unknown choice." };
  }
  const today = new Date().toISOString().slice(0, 10);
  const date = on ?? today;
  if (kind && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > today)) {
    return { ok: false, message: "Pick a date that isn't in the future." };
  }
  const { isSupabaseConfigured } = await import("@/lib/config");
  if (!isSupabaseConfigured) return { ok: false, message: "Demo mode: nothing saved." };
  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const admin = createSupabaseAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("is_admin, metadata")
    .eq("id", userId)
    .maybeSingle();
  if (!target) return { ok: false, message: "That person no longer exists." };
  if (target.is_admin && kind) {
    return { ok: false, message: "This person is an admin. Remove their admin access first (Admin Users)." };
  }
  const metadata = { ...(target.metadata ?? {}) } as Record<string, unknown>;
  if (kind) metadata.retention = { kind, on: date, by: me.id };
  else delete metadata.retention;
  const { error } = await admin.from("profiles").update({ metadata }).eq("id", userId);
  if (error) return { ok: false, message: error.message };
  revalidatePath(`/admin/starters/${userId}`);
  revalidatePath("/admin/starters");
  const { deleteOn } = await import("@/lib/retention");
  return {
    ok: true,
    message: kind ? `Saved. Their data will be deleted on ${deleteOn({ kind, on: date })}.` : "Mark removed.",
  };
}
