import { NextResponse } from "next/server";
import { getLearnerDashboardData } from "@/lib/academy-learner-dashboard";
import { joinErrorResponse, requireUser } from "@/lib/join-http";

/**
 * Signed-in members (401 otherwise): their OWN course enrolments. Live classes, join links, attendance and progress are
 * included only for enrolments that are active while the membership is active.
 */
export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await getLearnerDashboardData(auth.user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
