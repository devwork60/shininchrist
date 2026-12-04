import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { joinErrorResponse } from "@/lib/join-http";
import { JoinInputError } from "@/lib/join";
import {
  getOwnTeacherApplication,
  submitTeacherApplication,
  TeacherApplicationError,
} from "@/lib/teacher-applications";

// Vercel rejects request bodies over about 4.5 MB; stop earlier with a clear message.
const MAX_BODY_BYTES = 4_400_000;

/** The signed-in person's own application status. Never returns storage paths or links. */
export async function GET() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  const result = await getOwnTeacherApplication(user.id, user.roles);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Send a teacher application with a CV and a cover letter (PDF or Word .docx, 2 MB each), as multipart form data.
 * Needs a signed-in user; an active membership is not required. This never grants the teacher role.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  try {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_BYTES)
      throw new JoinInputError("Your files are too large. Each document must be under 2 MB.");
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data"))
      throw new JoinInputError("Please send the application as a form with your two documents.");
    const form = await request.formData().catch(() => {
      throw new JoinInputError("Your documents could not be read. Each must be under 2 MB.");
    });
    const result = await submitTeacherApplication(user, form);
    return NextResponse.json({ ok: true, reference: result.reference });
  } catch (error) {
    if (error instanceof TeacherApplicationError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    return joinErrorResponse(error);
  }
}
