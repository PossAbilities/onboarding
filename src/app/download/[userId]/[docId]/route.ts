import { getAssuranceLevel, getCurrentProfile } from "@/lib/auth";
import { buildDocument, isValidDocId, isValidUserId } from "@/lib/documents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function plain(status: number, text: string) {
  return new Response(text, { status, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" } });
}

/**
 * GET /download/:userId/:docId — a PDF of one onboarding document.
 * Signed in with two-factor, and either the person themselves or an admin.
 * Everything else gets the same "not found", so the link can't be used to
 * probe for other people's documents.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string; docId: string }> }) {
  const aal = await getAssuranceLevel();
  if (aal !== "aal2") return plain(401, "Please sign in with your authenticator app to download documents.");
  const viewer = await getCurrentProfile();
  if (!viewer) return plain(401, "Please sign in to download documents.");

  const { userId, docId } = await params;
  if (!isValidUserId(userId) || !isValidDocId(docId)) return plain(404, "Document not found.");
  if (viewer.id !== userId && !viewer.isAdmin) return plain(404, "Document not found.");

  let doc: Awaited<ReturnType<typeof buildDocument>>;
  try {
    doc = await buildDocument(viewer, userId, docId);
  } catch (e) {
    console.error("[download] failed to build document", docId, e instanceof Error ? e.message : e);
    return plain(500, "Sorry, that document couldn't be made just now. Please try again.");
  }
  if (!doc) return plain(404, "Document not found.");

  console.info(`[download] ${viewer.isAdmin ? "admin" : "candidate"} ${viewer.id} downloaded ${docId} for ${userId}`);

  // ASCII-only file name, plus the RFC 5987 form for anything else.
  const ascii = doc.filename.replace(/[^\w.-]/g, "_");
  return new Response(Buffer.from(doc.bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
      "Content-Length": String(doc.bytes.byteLength),
    },
  });
}
