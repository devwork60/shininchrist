import { NextResponse, type NextRequest } from "next/server";
import { getAdminEnrollments } from "@/lib/academy-enrollments-admin";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/** Admin only (401 signed out, 403 not an admin): course enrolment requests. ?status= and ?courseId= filter. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const params = request.nextUrl.searchParams;
    const enrollments = await getAdminEnrollments({ status: params.get("status"), courseId: params.get("courseId") });
    return NextResponse.json({ enrollments }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
