import { NextResponse } from "next/server";
import { getTeacherAssignedCourses } from "@/lib/academy-teacher-dashboard";
import { joinErrorResponse, requireTeacher } from "@/lib/join-http";

/**
 * Teachers only (401 signed out, 403 without the teacher role): the courses assigned to this teacher, their lessons,
 * and this teacher's own lesson revisions. Nothing else: no learners, no other teachers' work, no unassigned courses.
 */
export async function GET() {
  const auth = await requireTeacher();
  if (auth.response) return auth.response;
  try {
    const courses = await getTeacherAssignedCourses(auth.user.id);
    if (!courses) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ courses }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
