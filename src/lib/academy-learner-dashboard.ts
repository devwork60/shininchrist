import { isActiveMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * A member's own course dashboard. The database connection bypasses row level security, so the rule is applied here:
 * live classes (and their join links), attendance and progress are returned ONLY when the enrolment is "active" AND
 * the member's membership is active right now. For every other case (pending, rejected, withdrawn, or a membership
 * that is no longer active) those fields are never queried, and the answer holds only the enrolment status.
 * Reading the lessons themselves stays open to all active members on the public course page, as before.
 */

export type LearnerEnrollmentStatus = "pending" | "active" | "rejected" | "withdrawn";

export interface LearnerLiveClass {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "cancelled" | "completed";
  /** Scheduled and not ended yet (worked out on the server when the page was loaded). */
  upcoming: boolean;
  provider: string;
  /** Only for a scheduled class that has not ended yet. Never for cancelled or past classes. */
  joinUrl: string | null;
  /** Only once a class is completed and a recording was added. */
  recordingUrl: string | null;
}

export interface LearnerAttendance {
  liveClassId: string;
  classTitle: string;
  classStartsAt: string;
  status: "present" | "late" | "absent" | "excused";
  markedAt: string;
}

export interface LearnerCourse {
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  courseStatus: string;
  courseSummary: string;
  status: LearnerEnrollmentStatus;
  requestCount: number;
  requestedAt: string;
  decidedAt: string | null;
  /** The administrator's note, only when the request was rejected. */
  decisionNote: string | null;
  /** True only when the enrolment is active AND the membership is active: the fields below are filled only then. */
  unlocked: boolean;
  lessons: { id: string; title: string; completed: boolean }[];
  progress: { completed: number; total: number } | null;
  liveClasses: LearnerLiveClass[];
  attendance: LearnerAttendance[];
}

type EnrollmentRow = Awaited<ReturnType<typeof loadEnrollments>>[number];

const loadEnrollments = (userId: string, courseId?: string) =>
  prisma.academy_enrollments.findMany({
    where: { user_id: userId, ...(courseId ? { course_id: courseId } : {}) },
    orderBy: { requested_at: "desc" },
    include: { academy_courses: { select: { id: true, title: true, status: true, summary: true } } },
  });

const basic = (row: EnrollmentRow): LearnerCourse => ({
  enrollmentId: row.id,
  courseId: row.course_id,
  courseTitle: row.academy_courses.title,
  courseStatus: row.academy_courses.status,
  courseSummary: row.academy_courses.summary,
  status: row.status,
  requestCount: row.request_count,
  requestedAt: row.requested_at.toISOString(),
  decidedAt: row.decided_at?.toISOString() ?? null,
  decisionNote: row.status === "rejected" ? row.decision_note : null,
  unlocked: false,
  lessons: [],
  progress: null,
  liveClasses: [],
  attendance: [],
});

/** Builds the dashboard. Only the unlocked enrolments' ids are ever used to read classes, attendance and progress. */
const build = async (userId: string, rows: EnrollmentRow[]) => {
  const activeMember = await isActiveMember(userId);
  const unlocked = activeMember ? rows.filter((r) => r.status === "active") : [];
  const unlockedCourseIds = unlocked.map((r) => r.course_id);
  const unlockedEnrollmentIds = unlocked.map((r) => r.id);

  const [lessons, classes, attendance, progress] =
    unlocked.length === 0
      ? [[], [], [], []]
      : await Promise.all([
          prisma.academy_lessons.findMany({
            where: { course_id: { in: unlockedCourseIds } },
            orderBy: [{ position: "asc" }, { created_at: "asc" }],
            select: { id: true, course_id: true, title: true },
          }),
          prisma.academy_live_classes.findMany({
            where: { course_id: { in: unlockedCourseIds } },
            orderBy: { starts_at: "asc" },
          }),
          prisma.academy_attendance.findMany({
            where: { enrollment_id: { in: unlockedEnrollmentIds } },
            include: { academy_live_classes: { select: { title: true, starts_at: true } } },
            orderBy: { marked_at: "desc" },
          }),
          prisma.academy_lesson_progress.findMany({
            where: { enrollment_id: { in: unlockedEnrollmentIds } },
            select: { enrollment_id: true, lesson_id: true },
          }),
        ]);

  const now = Date.now();
  const courses = rows.map((row): LearnerCourse => {
    const view = basic(row);
    if (!activeMember || row.status !== "active") return view;
    const done = new Set(progress.filter((p) => p.enrollment_id === row.id).map((p) => p.lesson_id));
    const courseLessons = lessons.filter((l) => l.course_id === row.course_id);
    return {
      ...view,
      unlocked: true,
      lessons: courseLessons.map((l) => ({ id: l.id, title: l.title, completed: done.has(l.id) })),
      progress: { completed: courseLessons.filter((l) => done.has(l.id)).length, total: courseLessons.length },
      liveClasses: classes
        .filter((c) => c.course_id === row.course_id)
        .map((c) => ({
          id: c.id,
          title: c.title,
          description: c.description,
          startsAt: c.starts_at.toISOString(),
          endsAt: c.ends_at.toISOString(),
          status: c.status,
          upcoming: c.status === "scheduled" && c.ends_at.getTime() > now,
          provider: c.provider,
          joinUrl: c.status === "scheduled" && c.ends_at.getTime() > now && c.join_url ? c.join_url : null,
          recordingUrl: c.status === "completed" && c.recording_url ? c.recording_url : null,
        })),
      attendance: attendance
        .filter((a) => a.enrollment_id === row.id)
        .map((a) => ({
          liveClassId: a.live_class_id,
          classTitle: a.academy_live_classes.title,
          classStartsAt: a.academy_live_classes.starts_at.toISOString(),
          status: a.status,
          markedAt: a.marked_at.toISOString(),
        })),
    };
  });
  return { activeMember, courses };
};

/** All of the member's own enrolments, with the extra course data only where they are unlocked. */
export const getLearnerDashboardData = async (userId: string) => build(userId, await loadEnrollments(userId));

/** One of the member's own enrolments, or null when they never asked to join that course. */
export const getLearnerCourseDetail = async (userId: string, courseId: string) => {
  const rows = await loadEnrollments(userId, courseId);
  if (rows.length === 0) return null;
  const { activeMember, courses } = await build(userId, rows);
  return { activeMember, course: courses[0] };
};
