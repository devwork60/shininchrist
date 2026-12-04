import { NextResponse } from "next/server";
import { getTeacherAssignedCourseDetail } from "@/lib/academy-teacher-dashboard";
import { RevisionError, createTeacherLessonRevision } from "@/lib/academy-teacher-revisions";
import { joinErrorResponse, requireTeacher } from "@/lib/join-http";

/**
 * Teachers only (401 signed out, 403 without the teacher role). Sends a new lesson, or an edit of an existing lesson,
 * for an administrator to review. Body: { lessonId?, baseContentVersion?, title, summary?, content?, videoUrl?, position? }.
 * Leave lessonId out for a NEW lesson. The course must be assigned to this teacher (404 otherwise) and published.
 * Nothing here ever changes a published lesson.
 */
export async function POST(request: Request, ctx: { params: Promise<{ courseId: string }> }) {
  const auth = await requireTeacher();
  if (auth.response) return auth.response;
  const { courseId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new RevisionError(400, "Please fill in the lesson form.");
    const revision = await createTeacherLessonRevision(auth.user.id, courseId, body);
    const course = await getTeacherAssignedCourseDetail(auth.user.id, courseId);
    return NextResponse.json({ ok: true, revisionId: revision.id, course });
  } catch (error) {
    if (error instanceof RevisionError) {
      // A conflict comes with the latest course, so the page can show the lesson as it is now.
      const course =
        error.status === 409 ? await getTeacherAssignedCourseDetail(auth.user.id, courseId).catch(() => null) : null;
      return NextResponse.json({ error: error.message, ...(course ? { course } : {}) }, { status: error.status });
    }
    return joinErrorResponse(error);
  }
}
