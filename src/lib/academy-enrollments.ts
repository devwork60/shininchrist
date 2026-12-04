import { isActiveMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * A member's course enrolment requests. One row per member and course in academy_enrollments, and it is NEVER deleted:
 * withdrawing or being rejected only changes its status, and asking again reuses the same row, so attendance and
 * progress history stay attached to it. The database guard (migration 0010) enforces the same rules as this code
 * (active members only, published courses only, allowed status changes) and writes the "re-request" audit entry itself.
 * Admin approval ("pending" to "active") is a separate step; members can only request and withdraw here.
 */

export class EnrollmentError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type EnrollmentStatus = "none" | "pending" | "active" | "rejected" | "withdrawn";

export interface EnrollmentView {
  courseId: string;
  status: EnrollmentStatus;
  requestCount: number;
  requestedAt: string | null;
  decidedAt: string | null;
  /** The admin's note, shown to the member only when the request was rejected. */
  decisionNote: string | null;
}

const none = (courseId: string): EnrollmentView => ({
  courseId,
  status: "none",
  requestCount: 0,
  requestedAt: null,
  decidedAt: null,
  decisionNote: null,
});

const toView = (row: {
  course_id: string;
  status: EnrollmentStatus;
  request_count: number;
  requested_at: Date;
  decided_at: Date | null;
  decision_note: string | null;
}): EnrollmentView => ({
  courseId: row.course_id,
  status: row.status,
  requestCount: row.request_count,
  requestedAt: row.requested_at.toISOString(),
  decidedAt: row.decided_at?.toISOString() ?? null,
  decisionNote: row.status === "rejected" ? row.decision_note : null,
});

const SELECT = {
  course_id: true,
  status: true,
  request_count: true,
  requested_at: true,
  decided_at: true,
  decision_note: true,
} as const;

/** The member's own enrolment in one course ("none" if they never asked), and whether they may request one. */
export const getMemberCourseEnrollment = async (userId: string, courseId: string) => {
  const [row, canRequest] = await Promise.all([
    prisma.academy_enrollments.findUnique({
      where: { course_id_user_id: { course_id: courseId, user_id: userId } },
      select: SELECT,
    }),
    isActiveMember(userId),
  ]);
  return { enrollment: row ? toView(row) : none(courseId), canRequest };
};

/** All of the member's own enrolments. */
export const getMemberEnrollments = async (userId: string) => {
  const [rows, canRequest] = await Promise.all([
    prisma.academy_enrollments.findMany({
      where: { user_id: userId },
      orderBy: { requested_at: "desc" },
      select: SELECT,
    }),
    isActiveMember(userId),
  ]);
  return { enrollments: rows.map(toView), canRequest };
};

/** Turns the database guard's refusals (a race with a suspension, an unpublished course) into clear answers. */
const translate = (error: unknown): never => {
  const e = error as { message?: string; meta?: { message?: string; driverAdapterError?: { cause?: { originalMessage?: string } } }; cause?: { originalMessage?: string; message?: string } };
  const text = [e?.meta?.message, e?.meta?.driverAdapterError?.cause?.originalMessage, e?.cause?.originalMessage, e?.cause?.message, e?.message]
    .filter((x): x is string => typeof x === "string")
    .join(" | ");
  if (/only active members/i.test(text))
    throw new EnrollmentError(403, "Course enrolment is for active members. Your membership must be active first.");
  if (/not open for enrolment/i.test(text)) throw new EnrollmentError(404, "That course was not found.");
  throw error;
};

/**
 * Asks to join a course (or asks again after a rejection or a withdrawal, on the same record).
 * Needs an ACTIVE membership and a published course. The request then waits for an administrator.
 */
export const requestCourseEnrollment = async (input: { userId: string; courseId: string }) => {
  const { userId, courseId } = input;
  if (!(await isActiveMember(userId)))
    throw new EnrollmentError(
      403,
      "You can request a course once your membership is active. Complete your registration first.",
    );
  const course = await prisma.academy_courses.findUnique({ where: { id: courseId }, select: { status: true } });
  if (!course || course.status !== "published") throw new EnrollmentError(404, "That course was not found.");

  try {
    await prisma.$transaction(async (tx) => {
      // One request at a time per member and course.
      // $executeRaw: the lock function returns `void`, which the database driver cannot read back.
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${`enrollment:${userId}:${courseId}`}))`;
      const existing = await tx.academy_enrollments.findUnique({
        where: { course_id_user_id: { course_id: courseId, user_id: userId } },
        select: { id: true, status: true },
      });

      if (!existing) {
        const created = await tx.academy_enrollments.create({
          data: { course_id: courseId, user_id: userId, status: "pending" },
          select: { id: true },
        });
        await tx.audit_log.create({
          data: {
            actor_id: userId,
            action: "academy.enrollment_requested",
            target: `academy_enrollments:${created.id}`,
            details: { courseId },
          },
        });
        return;
      }
      if (existing.status === "pending")
        throw new EnrollmentError(409, "You already have a pending enrollment request for this course.");
      if (existing.status === "active") throw new EnrollmentError(409, "You are already enrolled in this course.");

      // Rejected or withdrawn: the SAME record goes back to pending. The database guard writes the
      // "academy.enrollment_rerequest" audit entry, counts the request, stamps the time and clears the old decision.
      // Attendance and progress stay as they are (they are only hidden while the enrolment is not active).
      const changed = await tx.academy_enrollments.updateMany({
        where: { id: existing.id, status: { in: ["rejected", "withdrawn"] } },
        data: { status: "pending" },
      });
      if (changed.count === 0) throw new EnrollmentError(409, "Your enrollment request has just changed. Please reload the page.");
    });
  } catch (error) {
    if (error instanceof EnrollmentError) throw error;
    if ((error as { code?: string }).code === "P2002")
      throw new EnrollmentError(409, "You already have a pending enrollment request for this course.");
    return translate(error);
  }
  return getMemberCourseEnrollment(userId, courseId);
};

/** Withdraws a pending or active enrolment. The record stays (status "withdrawn"), so history is kept. */
export const withdrawCourseEnrollment = async (input: { userId: string; courseId: string }) => {
  const { userId, courseId } = input;
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.academy_enrollments.findUnique({
        where: { course_id_user_id: { course_id: courseId, user_id: userId } },
        select: { id: true, status: true },
      });
      if (!existing) throw new EnrollmentError(404, "You have not requested this course.");
      if (existing.status === "withdrawn") throw new EnrollmentError(409, "You have already withdrawn from this course.");
      if (existing.status === "rejected")
        throw new EnrollmentError(409, "This request was not approved, so there is nothing to withdraw.");
      const changed = await tx.academy_enrollments.updateMany({
        where: { id: existing.id, status: { in: ["pending", "active"] } },
        data: { status: "withdrawn" },
      });
      if (changed.count === 0) throw new EnrollmentError(409, "Your enrollment has just changed. Please reload the page.");
      await tx.audit_log.create({
        data: {
          actor_id: userId,
          action: "academy.enrollment_withdrawn",
          target: `academy_enrollments:${existing.id}`,
          details: { courseId, from: existing.status },
        },
      });
    });
  } catch (error) {
    if (error instanceof EnrollmentError) throw error;
    return translate(error);
  }
  return getMemberCourseEnrollment(userId, courseId);
};
