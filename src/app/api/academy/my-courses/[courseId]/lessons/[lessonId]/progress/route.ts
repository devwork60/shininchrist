import { NextResponse } from "next/server";
import { ProgressError, setLessonCompletion } from "@/lib/academy-lesson-progress";
import { joinErrorResponse, requireUser } from "@/lib/join-http";

/**
 * Signed-in members (401 otherwise). Body: { completed: boolean }. Marks one lesson completed (or not) for the
 * member's OWN active enrolment, while their membership is active. Returns the updated progress for the course.
 */
export async function PUT(request: Request, ctx: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  const { courseId, lessonId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const progress = await setLessonCompletion({ userId: auth.user.id, courseId, lessonId, completed: body?.completed });
    return NextResponse.json({ ok: true, progress });
  } catch (error) {
    if (error instanceof ProgressError) return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
