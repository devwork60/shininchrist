import { NextResponse } from "next/server";
import { AttendanceError, getAdminClassAttendance, saveClassAttendance } from "@/lib/academy-attendance";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

type Ctx = { params: Promise<{ classId: string }> };

/** Admin only (401 signed out, 403 not an admin): the class and its learner roster with any marks already saved. */
export async function GET(_request: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { classId } = await ctx.params;
  try {
    const data = await getAdminClassAttendance(classId);
    if (!data) return NextResponse.json({ error: "Live class not found." }, { status: 404 });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}

/**
 * Admin only. Body: { entries: [{ enrollmentId, status: "present" | "late" | "absent" | "excused", note? }] }.
 * Saves all marks in one go (all or nothing); the admin is the signed-in user.
 */
export async function PUT(request: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { classId } = await ctx.params;
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const result = await saveClassAttendance({ classId, entries: body.entries, adminId: auth.user.id });
    return NextResponse.json({ ok: true, ...result, ...(await getAdminClassAttendance(classId)) });
  } catch (error) {
    if (error instanceof AttendanceError) return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
