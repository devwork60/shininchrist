import { prisma } from "@/lib/prisma";

/**
 * Attendance for live classes. ADMINS ONLY mark it (teachers and learners only ever read their own view). The admin
 * routes and page check the role on the server first, because the database connection bypasses row level security,
 * and the database does not check that an enrolment is active when attendance is written, so this code does.
 * One row per (live class, enrolment): saving again updates that row. Attendance rows are never deleted here, so a
 * learner's history stays if they later withdraw or are removed (it is only hidden from them while not enrolled).
 */

export class AttendanceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export interface RosterRow {
  enrollmentId: string;
  learnerName: string;
  learnerEmail: string;
  memberId: string | null;
  membershipStatus: string | null;
  enrollmentStatus: string;
  /** False for a learner who is no longer an active, enrolled member: their old mark is shown but cannot be changed. */
  markable: boolean;
  attendance: { status: AttendanceStatus; note: string | null; markedAt: string; markedBy: string | null } | null;
}

export interface ClassAttendance {
  liveClass: {
    id: string;
    title: string;
    startsAt: string;
    endsAt: string;
    status: string;
    course: { id: string; title: string };
  };
  roster: RosterRow[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The class, every learner currently enrolled (active), and anyone else who already has a mark for this class. */
export const getAdminClassAttendance = async (classId: string): Promise<ClassAttendance | null> => {
  if (!UUID.test(classId)) return null;
  const liveClass = await prisma.academy_live_classes.findUnique({
    where: { id: classId },
    include: { academy_courses: { select: { id: true, title: true } } },
  });
  if (!liveClass) return null;

  const [activeEnrollments, marks] = await Promise.all([
    prisma.academy_enrollments.findMany({
      where: { course_id: liveClass.course_id, status: "active" },
      select: { id: true, user_id: true, status: true },
    }),
    prisma.academy_attendance.findMany({ where: { live_class_id: classId } }),
  ]);
  // Learners with an old mark whose enrolment is no longer active (history, shown read-only).
  const missing = marks.map((m) => m.enrollment_id).filter((id) => !activeEnrollments.some((e) => e.id === id));
  const historical = missing.length
    ? await prisma.academy_enrollments.findMany({
        where: { id: { in: missing } },
        select: { id: true, user_id: true, status: true },
      })
    : [];
  const enrollments = [...activeEnrollments, ...historical];

  const people = [
    ...new Set([...enrollments.map((e) => e.user_id), ...marks.flatMap((m) => (m.marked_by ? [m.marked_by] : []))]),
  ];
  const [profiles, memberships] = await Promise.all([
    prisma.profiles.findMany({ where: { id: { in: people } }, select: { id: true, full_name: true, email: true } }),
    prisma.memberships.findMany({
      where: { user_id: { in: enrollments.map((e) => e.user_id) } },
      select: { user_id: true, member_id: true, status: true },
    }),
  ]);
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const membershipOf = new Map(memberships.map((m) => [m.user_id, m]));
  const markOf = new Map(marks.map((m) => [m.enrollment_id, m]));

  const roster = enrollments
    .map((e): RosterRow => {
      const profile = profileOf.get(e.user_id);
      const membership = membershipOf.get(e.user_id);
      const mark = markOf.get(e.id);
      const marker = mark?.marked_by ? profileOf.get(mark.marked_by) : undefined;
      return {
        enrollmentId: e.id,
        learnerName: profile?.full_name ?? "",
        learnerEmail: profile?.email ?? "",
        memberId: membership?.member_id ?? null,
        membershipStatus: membership?.status ?? null,
        enrollmentStatus: e.status,
        markable: e.status === "active" && membership?.status === "active",
        attendance: mark
          ? {
              status: mark.status,
              note: mark.note,
              markedAt: mark.marked_at.toISOString(),
              markedBy: marker ? marker.full_name || marker.email : null,
            }
          : null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.markable) - Number(a.markable) ||
        (a.learnerName || a.learnerEmail).localeCompare(b.learnerName || b.learnerEmail),
    );

  return {
    liveClass: {
      id: liveClass.id,
      title: liveClass.title,
      startsAt: liveClass.starts_at.toISOString(),
      endsAt: liveClass.ends_at.toISOString(),
      status: liveClass.status,
      course: liveClass.academy_courses,
    },
    roster,
  };
};

/**
 * Saves several marks for one class in ONE transaction (all or nothing). Every learner must be actively enrolled in this
 * class's course with an active membership. Marks are created or updated in place (one row per learner and class).
 */
export const saveClassAttendance = async (input: { classId: string; entries: unknown; adminId: string }) => {
  if (!UUID.test(input.classId)) throw new AttendanceError(404, "Live class not found.");
  if (!Array.isArray(input.entries) || input.entries.length === 0)
    throw new AttendanceError(400, "Mark at least one learner.");
  if (input.entries.length > 500) throw new AttendanceError(400, "Too many learners in one save.");

  const entries = input.entries.map((raw, i) => {
    const e = (raw ?? {}) as Record<string, unknown>;
    const enrollmentId = typeof e.enrollmentId === "string" ? e.enrollmentId : "";
    if (!UUID.test(enrollmentId)) throw new AttendanceError(400, `Row ${i + 1}: unknown learner.`);
    const status = String(e.status) as AttendanceStatus;
    if (!ATTENDANCE_STATUSES.includes(status)) throw new AttendanceError(400, `Row ${i + 1}: choose a valid attendance status.`);
    const note =
      (typeof e.note === "string" ? e.note : "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() || null;
    if (note && note.length > 500) throw new AttendanceError(400, `Row ${i + 1}: the note is too long (maximum 500 characters).`);
    return { enrollmentId, status, note };
  });
  if (new Set(entries.map((e) => e.enrollmentId)).size !== entries.length)
    throw new AttendanceError(400, "The same learner appears twice.");

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      select id from academy_live_classes where id = ${input.classId}::uuid for update`;
    if (locked.length === 0) throw new AttendanceError(404, "Live class not found.");
    const liveClass = await tx.academy_live_classes.findUniqueOrThrow({ where: { id: input.classId } });
    if (liveClass.status === "cancelled")
      throw new AttendanceError(400, "This class was cancelled, so attendance cannot be recorded.");

    const enrollments = await tx.academy_enrollments.findMany({
      where: { id: { in: entries.map((e) => e.enrollmentId) } },
      select: { id: true, course_id: true, status: true, user_id: true },
    });
    const memberships = await tx.memberships.findMany({
      where: { user_id: { in: enrollments.map((e) => e.user_id) } },
      select: { user_id: true, status: true },
    });
    const activeMember = new Set(memberships.filter((m) => m.status === "active").map((m) => m.user_id));
    for (const entry of entries) {
      const enrollment = enrollments.find((e) => e.id === entry.enrollmentId);
      if (!enrollment || enrollment.course_id !== liveClass.course_id)
        throw new AttendanceError(400, "One of the learners is not enrolled in this course.");
      if (enrollment.status !== "active" || !activeMember.has(enrollment.user_id))
        throw new AttendanceError(
          400,
          "One of the learners is no longer an active, enrolled member. Reload the page to see the current list.",
        );
    }

    const now = new Date();
    for (const entry of entries) {
      await tx.academy_attendance.upsert({
        where: { live_class_id_enrollment_id: { live_class_id: liveClass.id, enrollment_id: entry.enrollmentId } },
        create: {
          live_class_id: liveClass.id,
          enrollment_id: entry.enrollmentId,
          course_id: liveClass.course_id,
          status: entry.status,
          note: entry.note,
          marked_by: input.adminId,
          marked_at: now,
        },
        update: { status: entry.status, note: entry.note, marked_by: input.adminId, marked_at: now },
      });
    }

    const statuses: Record<string, number> = {};
    for (const e of entries) statuses[e.status] = (statuses[e.status] ?? 0) + 1;
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.attendance_recorded",
        target: liveClass.id,
        details: { courseId: liveClass.course_id, classTitle: liveClass.title, updatedCount: entries.length, statuses },
      },
    });
    return { updatedCount: entries.length };
  });
};
