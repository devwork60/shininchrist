import { NextResponse, type NextRequest } from "next/server";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";
import { isDocumentKind, signTeacherApplicationDocument } from "@/lib/teacher-applications-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Admin only: opens one private document of an application. ?kind=cv or ?kind=cover-letter (nothing else is accepted).
 * The file's location is read from the saved application, never from the request. The browser is sent to a download
 * link that works for about 90 seconds, and each use is recorded in the audit log.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const kind = request.nextUrl.searchParams.get("kind");
  if (!UUID.test(id) || !isDocumentKind(kind))
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    const url = await signTeacherApplicationDocument(auth.user.id, id, kind);
    if (!url) return NextResponse.json({ error: "That document was not found." }, { status: 404 });
    const response = NextResponse.redirect(url, 302);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return joinErrorResponse(error);
  }
}
