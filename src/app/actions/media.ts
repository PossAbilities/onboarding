"use server";

import { requireAdmin, requireProfile } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/config";
import { PHOTO_BUCKET, profilePhotoFolder } from "@/lib/profile-photo";

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB
const BUCKET = "media";

export type UploadResult = { url: string } | { error: string };

/**
 * Upload an image/video from the admin dashboard.
 *  - Connected mode: stored in the Supabase Storage `media` bucket (auto-created,
 *    public) and a durable public URL is returned.
 *  - Demo mode: returned as a self-contained data URL (works immediately in the
 *    running preview; connect Supabase for durable hosting).
 */
export async function uploadMediaAction(
  formData: FormData,
): Promise<UploadResult> {
  await requireAdmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "No file selected." };
  }
  if (file.size > MAX_BYTES) {
    return { error: "File is too large (max 12 MB). Try an optimised image." };
  }
  if (!/^(image|video)\//.test(file.type) && file.type !== "application/pdf") {
    return { error: "Only image, video or PDF files are allowed." };
  }

  if (!isSupabaseConfigured) {
    const buffer = Buffer.from(await file.arrayBuffer());
    return { url: `data:${file.type};base64,${buffer.toString("base64")}` };
  }

  try {
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const admin = createSupabaseAdminClient();

    // Ensure the public bucket exists (ignore "already exists").
    await admin.storage.createBucket(BUCKET, { public: true }).catch(() => {});

    const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "-").slice(-64);
    const path = `uploads/${Date.now()}-${safeName}`;
    const { error } = await admin.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) return { error: error.message };

    const { data } = admin.storage.from(BUCKET).getPublicUrl(path);
    return { url: data.publicUrl };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed." };
  }
}

const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB — the cropper outputs a small JPEG
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Upload a starter's own ID-badge photo. Unlike uploadMediaAction this is open
 * to any signed-in user, but only accepts JPEG/PNG/WebP images and always
 * writes under avatars/<their user id>/, so it can't be used to host other
 * files or overwrite anyone else's photo.
 */
export async function uploadProfilePhotoAction(
  formData: FormData,
): Promise<UploadResult> {
  const profile = await requireProfile();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "No photo selected." };
  }
  if (file.size > PHOTO_MAX_BYTES) {
    return { error: "That photo is too large (max 5 MB)." };
  }
  if (!PHOTO_TYPES.includes(file.type)) {
    return { error: "Please use a JPEG, PNG or WebP photo." };
  }

  if (!isSupabaseConfigured) {
    const buffer = Buffer.from(await file.arrayBuffer());
    return { url: `data:${file.type};base64,${buffer.toString("base64")}` };
  }

  try {
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const admin = createSupabaseAdminClient();
    await admin.storage.createBucket(PHOTO_BUCKET, { public: true }).catch(() => {});

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${profilePhotoFolder(profile.id)}/${Date.now()}.${ext}`;
    const { error } = await admin.storage
      .from(PHOTO_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) return { error: error.message };

    const { data } = admin.storage.from(PHOTO_BUCKET).getPublicUrl(path);
    return { url: data.publicUrl };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/**
 * Give an admin's browser a one-time signed link to upload one file into the
 * media bucket. The admin check happens here, with the service role, so the
 * upload doesn't depend on storage row-level policies (which refused uploads
 * on the self-hosted database). Large videos still go straight from the
 * browser, so the server-action size limit doesn't apply.
 */
export async function createMediaUploadUrlAction(
  fileName: string,
  contentType: string,
  size: number,
): Promise<{ path: string; token: string; publicUrl: string } | { error: string }> {
  await requireAdmin();
  if (!isSupabaseConfigured) return { error: "Storage isn't configured." };
  if (typeof size !== "number" || size <= 0 || size > 200 * 1024 * 1024) {
    return { error: "That file is too large (max 200 MB)." };
  }
  if (!/^(image|video)\//.test(contentType) && contentType !== "application/pdf") {
    return { error: "Only image, video or PDF files are allowed." };
  }
  const safeName = String(fileName).replace(/[^a-zA-Z0-9.\-_]/g, "-").slice(-60);
  const path = `uploads/${Date.now()}-${safeName}`;
  try {
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const admin = createSupabaseAdminClient();
    await admin.storage.createBucket(BUCKET, { public: true }).catch(() => {});
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) return { error: error?.message ?? "Couldn't start the upload." };
    const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(path);
    return { path: data.path, token: data.token, publicUrl: pub.publicUrl };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed." };
  }
}
