import { NextResponse } from "next/server";
import { getTeacherAssignedCourseDetail } from "@/lib/academy-teacher-dashboard";
import { RevisionError, withdrawTeacherLessonRevision } from "@/lib/academy-teacher-revisions";
import { joinErrorResponse, requireTeacher } from "@/lib/join-http";

/**
 * Teachers only (401 / 403). Body: { action: "withdraw" }. Withdraws this teacher's OWN pending submission.
 * Another teacher's submission, a decided one, or a course that is not assigned to this teacher is refused.
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ courseId: string; revisionId: string }> }) {
  const auth = await requireTeacher();
  if (auth.response) return auth.response;
  const { courseId, revisionId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.action !== "withdraw") throw new RevisionError(400, "Unknown action.");
    await withdrawTeacherLessonRevision(auth.user.id, courseId, revisionId);
    const course = await getTeacherAssignedCourseDetail(auth.user.id, courseId);
    return NextResponse.json({ ok: true, course });
  } catch (error) {
    if (error instanceof RevisionError) {
      const course =
        error.status === 409 ? await getTeacherAssignedCourseDetail(auth.user.id, courseId).catch(() => null) : null;
      return NextResponse.json({ error: error.message, ...(course ? { course } : {}) }, { status: error.status });
    }
    return joinErrorResponse(error);
  }
}
