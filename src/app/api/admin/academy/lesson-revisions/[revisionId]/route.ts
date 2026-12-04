import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import {
  ReviewError,
  approveLessonRevision,
  getAdminLessonRevisions,
  rejectLessonRevision,
} from "@/lib/academy-lesson-reviews";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";
import { ACADEMY_TAG, CONTENT_TAG } from "@/lib/site-content";

/**
 * Admin only (401 signed out, 403 not an admin). Body: { action: "approve" | "reject", note?: string }.
 * "approve" publishes the lesson (the note is optional); "reject" needs a note the teacher will read.
 * The admin is always the signed-in user, never something sent in the request.
 */
export async function PATCH(request: NextRequest, ctx: { params: Promise<{ revisionId: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { revisionId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const adminId = auth.user.id;
    if (body?.action === "approve") {
      await approveLessonRevision({ revisionId, adminId, note: body.note });
      // The lesson is live now: make the Academy pages pick it up straight away (same calls as the course editor's save).
      revalidateTag(CONTENT_TAG, { expire: 0 });
      revalidateTag(ACADEMY_TAG, { expire: 0 });
      revalidatePath("/", "layout");
    } else if (body?.action === "reject") {
      await rejectLessonRevision({ revisionId, adminId, note: body.note });
    } else {
      throw new ReviewError(400, "Choose Approve or Reject.");
    }
    return NextResponse.json({ ok: true, revisions: await getAdminLessonRevisions(adminId) });
  } catch (error) {
    if (error instanceof ReviewError) {
      // Conflicts come with the latest list so the page shows what is true now.
      const revisions = error.status === 409 ? await getAdminLessonRevisions(auth.user.id).catch(() => null) : null;
      return NextResponse.json({ error: error.message, ...(revisions ? { revisions } : {}) }, { status: error.status });
    }
    return joinErrorResponse(error);
  }
}
