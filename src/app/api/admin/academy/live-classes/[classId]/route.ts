import { NextResponse } from "next/server";
import { LiveClassError, getAdminLiveClasses, updateLiveClass } from "@/lib/academy-live-classes";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";

/**
 * Admin only (401 / 403). Body: any of { title, description, provider, startsAt, endsAt, joinUrl, recordingUrl, status }.
 * status: "scheduled" | "completed" | "cancelled" (scheduled -> completed/cancelled, cancelled -> scheduled).
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ classId: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { classId } = await ctx.params;
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    await updateLiveClass({
      classId,
      title: body.title,
      description: body.description,
      provider: body.provider,
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      joinUrl: body.joinUrl,
      recordingUrl: body.recordingUrl,
      status: body.status,
      adminId: auth.user.id,
    });
    return NextResponse.json({ ok: true, liveClasses: await getAdminLiveClasses() });
  } catch (error) {
    if (error instanceof LiveClassError) return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
