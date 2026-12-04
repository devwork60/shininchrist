import { prisma } from "@/lib/prisma";

/**
 * Admin review of teachers' lesson submissions: approving publishes the lesson, rejecting keeps it unpublished.
 * Admin only: the admin routes and page check the role on the server first (the database connection bypasses row
 * level security). Approval is done by the database function academy_approve_revision (migration 0010), which in one
 * transaction re-checks everything (pending, not self-approval, teacher still a teacher and assigned, lesson not
 * changed since) and then writes the lesson. The admin id always comes from the signed-in session.
 */

export class ReviewError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface LessonText {
  title: string;
  summary: string;
  content: string;
  videoUrl: string;
  position: number | null;
}

export interface LessonRevisionView {
  id: string;
  kind: "new" | "edit";
  status: "pending" | "approved" | "rejected" | "withdrawn";
  course: { id: string; title: string; status: string };
  teacher: { id: string | null; name: string; email: string };
  proposed: LessonText;
  /** The lesson as published now (edits only). */
  current: (LessonText & { contentVersion: number }) | null;
  baseContentVersion: number | null;
  /** The published lesson changed after the teacher started this edit, so it can no longer be approved. */
  stale: boolean;
  /** The author still holds the teacher role and is still assigned to the course (needed to approve). */
  authorEligible: boolean;
  /** Submitted by the admin who is looking at it (nobody approves their own work). */
  isOwn: boolean;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  publishedLessonId: string | null;
}

const STATUSES = ["pending", "approved", "rejected", "withdrawn"] as const;

/** All submissions (newest first, at most 200), with the live lesson alongside for comparison. */
export const getAdminLessonRevisions = async (adminId: string, status?: string | null) => {
  const rows = await prisma.academy_lesson_revisions.findMany({
    where: status && (STATUSES as readonly string[]).includes(status) ? { status: status as (typeof STATUSES)[number] } : {},
    orderBy: { created_at: "desc" },
    take: 200,
    include: {
      academy_courses: { select: { id: true, title: true, status: true } },
      academy_lessons: true,
    },
  });

  const teacherIds = [...new Set(rows.map((r) => r.teacher_id).filter((id): id is string => Boolean(id)))];
  const [profiles, roles, assignments] = await Promise.all([
    prisma.profiles.findMany({ where: { id: { in: teacherIds } }, select: { id: true, full_name: true, email: true } }),
    prisma.user_roles.findMany({ where: { user_id: { in: teacherIds }, role: "teacher" }, select: { user_id: true } }),
    prisma.academy_course_teachers.findMany({
      where: { teacher_id: { in: teacherIds } },
      select: { teacher_id: true, course_id: true },
    }),
  ]);
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const teachers = new Set(roles.map((r) => r.user_id));
  const assigned = new Set(assignments.map((a) => `${a.teacher_id}:${a.course_id}`));

  return rows.map((row): LessonRevisionView => {
    const lesson = row.academy_lessons;
    const profile = row.teacher_id ? profileById.get(row.teacher_id) : undefined;
    return {
      id: row.id,
      kind: row.lesson_id ? "edit" : "new",
      status: row.status,
      course: row.academy_courses,
      teacher: { id: row.teacher_id, name: profile?.full_name ?? "", email: profile?.email ?? "" },
      proposed: {
        title: row.title,
        summary: row.summary,
        content: row.content,
        videoUrl: row.video_url,
        position: row.position,
      },
      current: lesson
        ? {
            title: lesson.title,
            summary: lesson.summary,
            content: lesson.content,
            videoUrl: lesson.video_url,
            position: lesson.position,
            contentVersion: lesson.content_version,
          }
        : null,
      baseContentVersion: row.base_content_version,
      stale: row.status === "pending" && lesson !== null && lesson.content_version !== row.base_content_version,
      authorEligible:
        row.teacher_id !== null && teachers.has(row.teacher_id) && assigned.has(`${row.teacher_id}:${row.course_id}`),
      isOwn: row.teacher_id === adminId,
      createdAt: row.created_at.toISOString(),
      reviewedAt: row.reviewed_at?.toISOString() ?? null,
      reviewNote: row.review_note,
      publishedLessonId: row.published_lesson_id,
    };
  });
};

const cleanNote = (value: unknown, max: number) => {
  const text = (typeof value === "string" ? value : "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (text.length > max) throw new ReviewError(400, `The note is too long (maximum ${max} characters).`);
  return text;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pulls the text and SQLSTATE out of whatever shape the database driver's error has. */
const describe = (error: unknown) => {
  const e = error as {
    code?: string;
    message?: string;
    meta?: { code?: string; message?: string; driverAdapterError?: { cause?: { originalCode?: string; originalMessage?: string } } };
    cause?: { code?: string; message?: string; originalCode?: string; originalMessage?: string };
  };
  const text = [
    e?.meta?.message,
    e?.meta?.driverAdapterError?.cause?.originalMessage,
    e?.cause?.originalMessage,
    e?.cause?.message,
    e?.message,
  ]
    .filter((x): x is string => typeof x === "string")
    .join(" | ");
  const sqlstate = e?.meta?.code ?? e?.meta?.driverAdapterError?.cause?.originalCode ?? e?.cause?.originalCode ?? e?.cause?.code;
  return { text, sqlstate };
};

/** Turns the database function's refusals into clear messages and HTTP statuses. Anything unknown is rethrown. */
const translateApprovalError = (error: unknown): never => {
  const { text, sqlstate } = describe(error);
  if (/cannot approve their own/i.test(text)) throw new ReviewError(403, "You cannot approve your own lesson submission.");
  if (sqlstate === "40001" || /stale revision|changed since this revision/i.test(text))
    throw new ReviewError(
      409,
      "This lesson was updated after the teacher submitted this revision. Reject this stale revision so the teacher can submit an updated version.",
    );
  if (/already been decided|decided revision cannot be changed/i.test(text))
    throw new ReviewError(409, "This submission has already been decided or withdrawn.");
  if (/no longer holds the teacher role|no longer assigned|teacher role or the course assignment/i.test(text))
    throw new ReviewError(
      409,
      "The teacher no longer holds the teacher role or is no longer assigned to this course. Assign them again first, or reject this submission.",
    );
  if (/only an admin/i.test(text)) throw new ReviewError(403, "Only an administrator can approve a submission.");
  if (sqlstate === "P0002" || /revision not found/i.test(text)) throw new ReviewError(404, "Submission not found.");
  throw error;
};

/**
 * Approves and publishes a submission through the database function, as the signed-in admin. A new lesson is added to
 * the course; an edit replaces the lesson's text. Returns the id of the published lesson.
 */
export const approveLessonRevision = async (input: { revisionId: string; adminId: string; note?: unknown }) => {
  if (!UUID.test(input.revisionId)) throw new ReviewError(404, "Submission not found.");
  const note = cleanNote(input.note, 2000);

  // Clear messages for the usual cases; the function re-checks all of it atomically, so a race still cannot get through.
  const revision = await prisma.academy_lesson_revisions.findUnique({
    where: { id: input.revisionId },
    select: { status: true, teacher_id: true },
  });
  if (!revision) throw new ReviewError(404, "Submission not found.");
  if (revision.status !== "pending") throw new ReviewError(409, "This submission has already been decided or withdrawn.");
  if (revision.teacher_id === input.adminId) throw new ReviewError(403, "You cannot approve your own lesson submission.");

  try {
    const rows = await prisma.$queryRaw<{ lesson_id: string | null }[]>`
      select (academy_approve_revision(${input.revisionId}::uuid, ${input.adminId}::uuid, ${note || null}::text)).published_lesson_id as lesson_id`;
    return { lessonId: rows[0]?.lesson_id ?? null };
  } catch (error) {
    return translateApprovalError(error);
  }
};

/**
 * Rejects a pending submission. A reason is required (the teacher reads it). The published lesson is not touched.
 * The status condition is part of the update, so a decision made a moment ago is never overwritten (409).
 */
export const rejectLessonRevision = async (input: { revisionId: string; adminId: string; note?: unknown }) => {
  if (!UUID.test(input.revisionId)) throw new ReviewError(404, "Submission not found.");
  const note = cleanNote(input.note, 2000);
  if (!note) throw new ReviewError(400, "Please write a note explaining why it was not approved. The teacher will read it.");

  await prisma.$transaction(async (tx) => {
    const revision = await tx.academy_lesson_revisions.findUnique({
      where: { id: input.revisionId },
      select: { course_id: true, lesson_id: true, teacher_id: true },
    });
    if (!revision) throw new ReviewError(404, "Submission not found.");
    const changed = await tx.academy_lesson_revisions.updateMany({
      where: { id: input.revisionId, status: "pending" },
      data: { status: "rejected", reviewed_by: input.adminId, reviewed_at: new Date(), review_note: note },
    });
    if (changed.count === 0) throw new ReviewError(409, "This submission has already been decided or withdrawn.");
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.lesson_revision_rejected",
        target: `academy_lesson_revisions:${input.revisionId}`,
        details: { courseId: revision.course_id, lessonId: revision.lesson_id, teacherId: revision.teacher_id },
      },
    });
  });
};
