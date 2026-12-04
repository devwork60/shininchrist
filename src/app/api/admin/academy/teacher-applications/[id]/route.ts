import { NextResponse, type NextRequest } from "next/server";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";
import { TeacherApplicationError } from "@/lib/teacher-applications";
import { decideTeacherApplication, getTeacherApplication } from "@/lib/teacher-applications-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Ctx = { params: Promise<{ id: string }> };

/** Admin only: one application with the applicant's details. Documents are opened through the /document route. */
export async function GET(_request: NextRequest, ctx: Ctx) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid application id" }, { status: 400 });
  try {
    const application = await getTeacherApplication(id);
    if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
    return NextResponse.json({ application }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}

/**
 * Admin only: decide an application. Body: { decision: "under_review" | "accepted" | "declined",
 * adminNotes?: string (internal), decisionMessage?: string (the applicant can read it) }.
 * "accepted" gives the applicant the teacher role. An application that is already decided cannot be decided again.
 */
export async function PATCH(request: NextRequest, ctx: Ctx) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid application id" }, { status: 400 });
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const application = await decideTeacherApplication(auth.user, id, {
      decision: body?.decision,
      adminNotes: body?.adminNotes,
      decisionMessage: body?.decisionMessage,
    });
    return NextResponse.json({ ok: true, application });
  } catch (error) {
    if (error instanceof TeacherApplicationError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
