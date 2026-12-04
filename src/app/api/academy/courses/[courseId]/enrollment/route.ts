import { NextResponse } from "next/server";
import { EnrollmentError, requestCourseEnrollment, withdrawCourseEnrollment } from "@/lib/academy-enrollments";
import { joinErrorResponse, requireUser } from "@/lib/join-http";

type Ctx = { params: Promise<{ courseId: string }> };

const fail = (error: unknown) =>
  error instanceof EnrollmentError ? NextResponse.json({ error: error.message }, { status: error.status }) : joinErrorResponse(error);

/**
 * Signed-in active members (401 signed out, 403 if the membership is not active): ask to join a published course, or ask
 * again after a rejection or withdrawal. The request waits for an administrator. The member is always the signed-in user.
 */
export async function POST(_request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  const { courseId } = await ctx.params;
  try {
    return NextResponse.json({ ok: true, ...(await requestCourseEnrollment({ userId: auth.user.id, courseId })) });
  } catch (error) {
    return fail(error);
  }
}

/** Body: { action: "withdraw" }. Withdraws the signed-in member's own pending or active enrolment (the record is kept). */
export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  const { courseId } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.action !== "withdraw") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await withdrawCourseEnrollment({ userId: auth.user.id, courseId })) });
  } catch (error) {
    return fail(error);
  }
}
