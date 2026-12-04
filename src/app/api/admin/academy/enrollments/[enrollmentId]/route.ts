import { NextResponse, type NextRequest } from "next/server";
import {
  EnrollmentAdminError,
  approveEnrollment,
  getAdminEnrollments,
  rejectEnrollment,
} from "@/lib/academy-enrollments-admin";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/**
 * Admin only (401 signed out, 403 not an admin). Body: { action: "approve" | "reject", note?: string }.
 * "approve" activates a pending request; "reject" rejects a pending request or removes an active learner and needs a
 * note the member will read. The acting admin is always the signed-in user, never something sent in the request.
 */
export async function PATCH(request: NextRequest, ctx: { params: Promise<{ enrollmentId: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { enrollmentId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const adminId = auth.user.id;
    if (body?.action === "approve") await approveEnrollment({ enrollmentId, adminId, note: body.note });
    else if (body?.action === "reject") await rejectEnrollment({ enrollmentId, adminId, note: body.note });
    else throw new EnrollmentAdminError(400, "Choose Approve or Reject.");
    return NextResponse.json({ ok: true, enrollments: await getAdminEnrollments() });
  } catch (error) {
    if (error instanceof EnrollmentAdminError) {
      // A conflict comes with the latest list so the page shows what is true now.
      const enrollments = error.status === 409 ? await getAdminEnrollments().catch(() => null) : null;
      return NextResponse.json({ error: error.message, ...(enrollments ? { enrollments } : {}) }, { status: error.status });
    }
    return joinErrorResponse(error);
  }
}
