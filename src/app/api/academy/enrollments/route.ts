import { NextResponse } from "next/server";
import { getMemberEnrollments } from "@/lib/academy-enrollments";
import { joinErrorResponse, requireUser } from "@/lib/join-http";

/** Signed-in members only (401 otherwise): their OWN course enrolments and whether they may request one. */
export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await getMemberEnrollments(auth.user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
