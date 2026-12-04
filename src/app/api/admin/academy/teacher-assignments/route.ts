import { NextResponse } from "next/server";
import {
  AssignmentError,
  assignTeacherToCourse,
  getAdminTeacherAssignmentsData,
  removeTeacherFromCourse,
} from "@/lib/academy-teacher-assignments";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/** Admin only (401 signed out, 403 not an admin) for every method below. */

const fail = (error: unknown) =>
  error instanceof AssignmentError
    ? NextResponse.json({ error: error.message }, { status: error.status })
    : joinErrorResponse(error);

/** Current assignments, the approved teachers, and the courses (with whether each can take a teacher). */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await getAdminTeacherAssignmentsData(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error);
  }
}

/** Body: { courseId, teacherId }. The course must be published and the person must hold the teacher role. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    await assignTeacherToCourse({ courseId: body?.courseId, teacherId: body?.teacherId, adminId: auth.user.id });
    return NextResponse.json({ ok: true, ...(await getAdminTeacherAssignmentsData()) });
  } catch (error) {
    return fail(error);
  }
}

/** Body: { courseId, teacherId }. Removes one assignment. */
export async function DELETE(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    await removeTeacherFromCourse({ courseId: body?.courseId, teacherId: body?.teacherId, adminId: auth.user.id });
    return NextResponse.json({ ok: true, ...(await getAdminTeacherAssignmentsData()) });
  } catch (error) {
    return fail(error);
  }
}
