import { NextResponse, type NextRequest } from "next/server";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";
import { listTeacherApplications } from "@/lib/teacher-applications-admin";

/** Admin only (401 signed out, 403 not an admin): the teacher applications, newest first. ?status= filters by status. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const applications = await listTeacherApplications(request.nextUrl.searchParams.get("status"));
    return NextResponse.json({ applications }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
