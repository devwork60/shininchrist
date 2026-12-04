import { NextResponse, type NextRequest } from "next/server";
import { LiveClassError, createLiveClass, getAdminLiveClasses } from "@/lib/academy-live-classes";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/** Admin only (401 signed out, 403 not an admin) for both methods. */

/** Every live class, newest first. ?courseId= filters by course. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const liveClasses = await getAdminLiveClasses(request.nextUrl.searchParams.get("courseId"));
    return NextResponse.json({ liveClasses }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return joinErrorResponse(error);
  }
}

/** Body: { courseId, title, description?, provider?, startsAt, endsAt, joinUrl } (times as ISO strings, link https only). */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const created = await createLiveClass({
      courseId: body.courseId,
      title: body.title,
      description: body.description,
      provider: body.provider,
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      joinUrl: body.joinUrl,
      adminId: auth.user.id,
    });
    return NextResponse.json({ ok: true, id: created.id, liveClasses: await getAdminLiveClasses() });
  } catch (error) {
    if (error instanceof LiveClassError) return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
