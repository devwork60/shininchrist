import { NextResponse, type NextRequest } from "next/server";
import { getAdminLessonRevisions } from "@/lib/academy-lesson-reviews";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/** Admin only (401 signed out, 403 not an admin): teachers' lesson submissions, with the live lesson for comparison. ?status= filters. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const revisions = await getAdminLessonRevisions(auth.user.id, request.nextUrl.searchParams.get("status"));
    return NextResponse.json({ revisions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}
