import { NextResponse } from "next/server";
import { getLearnerCourseDetail } from "@/lib/academy-learner-dashboard";
import { joinErrorResponse, requireUser } from "@/lib/join-http";

/** Signed-in members (401 otherwise): one of their OWN enrolments (404 when they never asked to join that course). */
export async function GET(_request: Request, ctx: { params: Promise<{ courseId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  const { courseId } = await ctx.params;
  try {
    const detail = await getLearnerCourseDetail(auth.user.id, courseId);
    if (!detail) return NextResponse.json({ error: "You are not enrolled in that course." }, { status: 404 });
    return NextResponse.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
