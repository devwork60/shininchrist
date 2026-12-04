import { NextResponse } from "next/server";
import { getTeacherAssignedCourseDetail } from "@/lib/academy-teacher-dashboard";
import { joinErrorResponse, requireTeacher } from "@/lib/join-http";

/**
 * Teachers only: one assigned course. A course that is not assigned to this teacher answers 404, the same as a course
 * that does not exist, so its existence is not revealed.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ courseId: string }> }) {
  const auth = await requireTeacher();
  if (auth.response) return auth.response;
  const { courseId } = await ctx.params;
  try {
    const course = await getTeacherAssignedCourseDetail(auth.user.id, courseId);
    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    return NextResponse.json({ course }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
