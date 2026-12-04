import { notifyEnrollmentDecision } from "@/lib/email/notify";
import { prisma } from "@/lib/prisma";

/**
 * Admin review of course enrolment requests. Admin only: the admin routes and page check the role on the server first
 * (the database connection bypasses row level security). An enrolment row is never deleted, and attendance and progress
 * are never touched here: removing a learner only changes the status. The database guard (migration 0010) also requires
 * an admin as "decided_by" for these changes and stamps the decision time.
 */

export class EnrollmentAdminError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface AdminEnrollmentView {
  id: string;
  status: "pending" | "active" | "rejected" | "withdrawn";
  course: { id: string; title: string; status: string };
  member: { id: string; name: string; email: string; memberId: string | null; membershipStatus: string | null };
  requestCount: number;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
  /** Lessons this learner has completed out of the course's lessons (read-only). Kept even after leaving the course. */
  progress: { completed: number; total: number };
}

const STATUSES = ["pending", "active", "rejected", "withdrawn"] as const;

/** Up to 300 enrolments, pending first and then the most recent request first. Optional status and course filters. */
export const getAdminEnrollments = async (filter: { status?: string | null; courseId?: string | null } = {}) => {
  const rows = await prisma.academy_enrollments.findMany({
    where: {
      ...(filter.status && (STATUSES as readonly string[]).includes(filter.status)
        ? { status: filter.status as (typeof STATUSES)[number] }
        : {}),
      ...(filter.courseId ? { course_id: filter.courseId } : {}),
    },
    orderBy: { requested_at: "desc" },
    take: 300,
    include: { academy_courses: { select: { id: true, title: true, status: true } } },
  });

  const ids = [...new Set(rows.flatMap((r) => [r.user_id, ...(r.decided_by ? [r.decided_by] : [])]))];
  const [profiles, memberships] = await Promise.all([
    prisma.profiles.findMany({ where: { id: { in: ids } }, select: { id: true, full_name: true, email: true } }),
    prisma.memberships.findMany({ where: { user_id: { in: ids } }, select: { user_id: true, member_id: true, status: true } }),
  ]);
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const membershipById = new Map(memberships.map((m) => [m.user_id, m]));

  // Read-only progress: completed lessons per enrolment (only lessons that still exist) out of the course's lessons.
  const courseIds = [...new Set(rows.map((r) => r.course_id))];
  const [lessons, done] = await Promise.all([
    prisma.academy_lessons.findMany({ where: { course_id: { in: courseIds } }, select: { course_id: true, id: true } }),
    prisma.academy_lesson_progress.findMany({
      where: { enrollment_id: { in: rows.map((r) => r.id) } },
      select: { enrollment_id: true, lesson_id: true },
    }),
  ]);
  const lessonCount = new Map<string, number>();
  for (const l of lessons) lessonCount.set(l.course_id, (lessonCount.get(l.course_id) ?? 0) + 1);
  const lessonKeys = new Set(lessons.map((l) => `${l.course_id}/${l.id}`));
  const courseOfEnrollment = new Map(rows.map((r) => [r.id, r.course_id]));
  const doneCount = new Map<string, number>();
  for (const d of done)
    if (lessonKeys.has(`${courseOfEnrollment.get(d.enrollment_id)}/${d.lesson_id}`))
      doneCount.set(d.enrollment_id, (doneCount.get(d.enrollment_id) ?? 0) + 1);

  const views = rows.map((row): AdminEnrollmentView => {
    const profile = profileById.get(row.user_id);
    const membership = membershipById.get(row.user_id);
    const decider = row.decided_by ? profileById.get(row.decided_by) : undefined;
    return {
      id: row.id,
      status: row.status,
      course: row.academy_courses,
      member: {
        id: row.user_id,
        name: profile?.full_name ?? "",
        email: profile?.email ?? "",
        memberId: membership?.member_id ?? null,
        membershipStatus: membership?.status ?? null,
      },
      requestCount: row.request_count,
      requestedAt: row.requested_at.toISOString(),
      decidedAt: row.decided_at?.toISOString() ?? null,
      decidedBy: decider ? decider.full_name || decider.email : null,
      decisionNote: row.decision_note,
      progress: { completed: doneCount.get(row.id) ?? 0, total: lessonCount.get(row.course_id) ?? 0 },
    };
  });
  // Pending first (the work to do); the order within each group stays "most recent request first".
  return views.sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cleanNote = (value: unknown) => {
  const text = (typeof value === "string" ? value : "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (text.length > 2000) throw new EnrollmentAdminError(400, "The note is too long (maximum 2000 characters).");
  return text;
};

/** Locks the enrolment row for the rest of the transaction, so two admins cannot decide it at once. */
const lock = async (tx: Pick<typeof prisma, "$queryRaw" | "academy_enrollments">, id: string) => {
  const locked = await tx.$queryRaw<{ id: string }[]>`select id from academy_enrollments where id = ${id}::uuid for update`;
  if (locked.length === 0) throw new EnrollmentAdminError(404, "Enrollment not found.");
  return tx.academy_enrollments.findUniqueOrThrow({
    where: { id },
    include: { academy_courses: { select: { title: true, status: true } } },
  });
};

const emailTo = async (userId: string) => {
  const profile = await prisma.profiles.findUnique({ where: { id: userId }, select: { full_name: true, email: true } });
  return { name: profile?.full_name ?? "", email: profile?.email ?? "" };
};

/**
 * Approves a PENDING request: the course must still be published and the member's membership still active. The
 * enrolment becomes active, the member gets the (informational) "learner" role if they do not have it, and the member
 * is emailed once the decision is saved (a mail problem never undoes it).
 */
export const approveEnrollment = async (input: { enrollmentId: string; adminId: string; note?: unknown }) => {
  if (!UUID.test(input.enrollmentId)) throw new EnrollmentAdminError(404, "Enrollment not found.");
  const note = cleanNote(input.note);

  const result = await prisma.$transaction(async (tx) => {
    const row = await lock(tx, input.enrollmentId);
    if (row.status !== "pending")
      throw new EnrollmentAdminError(
        409,
        row.status === "active" ? "This member is already enrolled." : "This request is no longer pending (it was rejected or withdrawn).",
      );
    if (row.academy_courses.status !== "published")
      throw new EnrollmentAdminError(400, "This course is not published, so enrollments cannot be approved. Publish it first.");
    const membership = await tx.memberships.findUnique({ where: { user_id: row.user_id }, select: { status: true, member_id: true } });
    if (membership?.status !== "active")
      throw new EnrollmentAdminError(400, "This member's membership is no longer active, so the enrollment cannot be approved.");

    await tx.academy_enrollments.update({
      where: { id: row.id },
      data: { status: "active", decided_by: input.adminId, decision_note: note || null },
    });
    await tx.user_roles.createMany({ data: [{ user_id: row.user_id, role: "learner" }], skipDuplicates: true });
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.enrollment_approved",
        target: row.id,
        details: {
          courseId: row.course_id,
          courseTitle: row.academy_courses.title,
          userId: row.user_id,
          memberId: membership.member_id,
          requestCount: row.request_count,
          decisionNote: note || null,
        },
      },
    });
    return { userId: row.user_id, requestCount: row.request_count, courseTitle: row.academy_courses.title };
  });

  try {
    const to = await emailTo(result.userId);
    await notifyEnrollmentDecision(input.enrollmentId, result.requestCount, to.email, to.name, result.courseTitle, true, note);
  } catch (error) {
    console.error("[enrollment] approval email failed:", error);
  }
};

/**
 * Rejects a PENDING request, or removes an ACTIVE learner (the same status, "rejected"). A note is required: the member
 * reads it. The acting admin is recorded as the decider, replacing any earlier approver. The row is kept, and the
 * member's attendance and progress history stays (it is only hidden from them while they are not enrolled).
 */
export const rejectEnrollment = async (input: { enrollmentId: string; adminId: string; note?: unknown }) => {
  if (!UUID.test(input.enrollmentId)) throw new EnrollmentAdminError(404, "Enrollment not found.");
  const note = cleanNote(input.note);
  if (!note) throw new EnrollmentAdminError(400, "Please write a note explaining why. The member will read it.");

  const result = await prisma.$transaction(async (tx) => {
    const row = await lock(tx, input.enrollmentId);
    if (row.status !== "pending" && row.status !== "active")
      throw new EnrollmentAdminError(409, "This request has already been rejected or withdrawn.");
    await tx.academy_enrollments.update({
      where: { id: row.id },
      data: { status: "rejected", decided_by: input.adminId, decision_note: note },
    });
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.enrollment_rejected",
        target: row.id,
        details: {
          courseId: row.course_id,
          courseTitle: row.academy_courses.title,
          userId: row.user_id,
          previousStatus: row.status,
          requestCount: row.request_count,
          decisionNote: note,
        },
      },
    });
    return { userId: row.user_id, requestCount: row.request_count, courseTitle: row.academy_courses.title };
  });

  try {
    const to = await emailTo(result.userId);
    await notifyEnrollmentDecision(input.enrollmentId, result.requestCount, to.email, to.name, result.courseTitle, false, note);
  } catch (error) {
    console.error("[enrollment] rejection email failed:", error);
  }
};
