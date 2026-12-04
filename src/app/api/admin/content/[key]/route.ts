import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { AcademyConflictError } from "@/lib/academy-courses";
import { joinErrorResponse, requireAdmin } from "@/lib/join-http";
import { CONTENT_TAG, saveSiteContent } from "@/lib/site-content";
import { CONTENT_KEYS } from "@/lib/site-content-schema";

/**
 * Admin only (401 signed out, 403 not an admin): save one editable section. Everything is validated on the server.
 * For the Academy courses the body also carries the "version" the editor loaded; if the courses changed since, nothing
 * is saved and the answer is 409 Conflict.
 */
export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/admin/content/[key]">,
) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  const admin = auth.user;

  const { key } = await ctx.params;
  if (!(CONTENT_KEYS as readonly string[]).includes(key))
    return NextResponse.json({ error: "Unknown section" }, { status: 404 });

  try {
    const result = await saveSiteContent(admin.id, key, await request.json());
    // Make the public pages pick up the change on the next visit.
    revalidateTag(CONTENT_TAG, { expire: 0 });
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, ...(result ?? {}) });
  } catch (error) {
    if (error instanceof AcademyConflictError)
      return NextResponse.json({ error: error.message, conflict: true }, { status: 409 });
    return joinErrorResponse(error);
  }
}
