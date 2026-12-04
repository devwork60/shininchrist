import { prisma } from "@/lib/prisma";

/**
 * What an approved teacher may see: ONLY the courses assigned to them, those courses' lessons, and their OWN lesson
 * revisions. Never learner enrolments, attendance, progress, other teachers' revisions, or admin notes.
 *
 * The database connection bypasses row level security, so these functions check both facts themselves every time:
 * the person holds the teacher role (user_roles) AND the course is assigned to them (academy_course_teachers).
 */

export interface TeacherLesson {
  id: string;
  title: string;
  summary: string;
  content: string;
  videoUrl: string;
  position: number;
  contentVersion: number;
}

export interface TeacherRevision {
  id: string;
  lessonId: string | null;
  /** The lesson's current title, or null for a proposed new lesson. */
  lessonTitle: string | null;
  title: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  baseContentVersion: number | null;
  /** True when the lesson has changed since this pending revision was started (it can no longer be approved). */
  stale: boolean;
  /** The admin's note to the teacher (shown for decided revisions). */
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface TeacherLiveClass {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  provider: string;
  status: "scheduled" | "cancelled" | "completed";
  upcoming: boolean;
  joinUrl: string | null;
  recordingUrl: string | null;
}

export interface TeacherCourse {
  id: string;
  title: string;
  field: string;
  summary: string;
  description: string;
  image: string;
  imageAlt: string;
  level: string;
  duration: string;
  status: string;
  assignedAt: string;
  lessons: TeacherLesson[];
  revisions: TeacherRevision[];
  /** Read-only. The meeting link is given only for a scheduled class that has not ended. */
  liveClasses: TeacherLiveClass[];
}

const isTeacher = async (userId: string) =>
  Boolean(
    await prisma.user_roles.findUnique({
      where: { user_id_role: { user_id: userId, role: "teacher" } },
      select: { user_id: true },
    }),
  );

const loadCourses = async (teacherId: string, courseId?: string): Promise<TeacherCourse[]> => {
  const assignments = await prisma.academy_course_teachers.findMany({
    where: { teacher_id: teacherId, ...(courseId ? { course_id: courseId } : {}) },
    select: {
      created_at: true,
      academy_courses: {
        include: { academy_lessons: { orderBy: [{ position: "asc" }, { created_at: "asc" }] } },
      },
    },
  });
  if (assignments.length === 0) return [];

  // Only this teacher's own revisions, and only for the courses assigned to them.
  const revisions = await prisma.academy_lesson_revisions.findMany({
    where: { teacher_id: teacherId, course_id: { in: assignments.map((a) => a.academy_courses.id) } },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      course_id: true,
      lesson_id: true,
      title: true,
      status: true,
      base_content_version: true,
      review_note: true,
      created_at: true,
      reviewed_at: true,
    },
  });

  // Live classes of the ASSIGNED courses only (the ids come from this teacher's own assignments).
  const classes = await prisma.academy_live_classes.findMany({
    where: { course_id: { in: assignments.map((a) => a.academy_courses.id) } },
    orderBy: { starts_at: "asc" },
  });
  const now = Date.now();

  return [...assignments]
    .sort(
      (a, b) =>
        a.academy_courses.position - b.academy_courses.position ||
        a.academy_courses.created_at.getTime() - b.academy_courses.created_at.getTime(),
    )
    .map((assignment) => {
      const course = assignment.academy_courses;
      const lessonById = new Map(course.academy_lessons.map((lesson) => [lesson.id, lesson]));
      return {
        id: course.id,
        title: course.title,
        field: course.field,
        summary: course.summary,
        description: course.description,
        image: course.image,
        imageAlt: course.image_alt,
        level: course.level,
        duration: course.duration,
        status: course.status,
        assignedAt: assignment.created_at.toISOString(),
        lessons: course.academy_lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          summary: lesson.summary,
          content: lesson.content,
          videoUrl: lesson.video_url,
          position: lesson.position,
          contentVersion: lesson.content_version,
        })),
        liveClasses: classes
          .filter((c) => c.course_id === course.id)
          .map((c) => {
            const upcoming = c.status === "scheduled" && c.ends_at.getTime() > now;
            return {
              id: c.id,
              title: c.title,
              description: c.description,
              startsAt: c.starts_at.toISOString(),
              endsAt: c.ends_at.toISOString(),
              provider: c.provider,
              status: c.status,
              upcoming,
              joinUrl: upcoming && c.join_url ? c.join_url : null,
              recordingUrl: c.status === "completed" && c.recording_url ? c.recording_url : null,
            };
          }),
        revisions: revisions
          .filter((revision) => revision.course_id === course.id)
          .map((revision) => {
            const lesson = revision.lesson_id ? lessonById.get(revision.lesson_id) : undefined;
            return {
              id: revision.id,
              lessonId: revision.lesson_id,
              lessonTitle: lesson?.title ?? null,
              title: revision.title,
              status: revision.status,
              baseContentVersion: revision.base_content_version,
              stale:
                revision.status === "pending" &&
                lesson !== undefined &&
                lesson.content_version !== revision.base_content_version,
              reviewNote: revision.status === "pending" ? null : revision.review_note,
              createdAt: revision.created_at.toISOString(),
              reviewedAt: revision.reviewed_at?.toISOString() ?? null,
            };
          }),
      };
    });
};

/** The teacher's assigned courses, or null when the person does not hold the teacher role. */
export const getTeacherAssignedCourses = async (teacherId: string): Promise<TeacherCourse[] | null> => {
  if (!(await isTeacher(teacherId))) return null;
  return loadCourses(teacherId);
};

/** One assigned course, or null when the person is not a teacher OR the course is not assigned to them. */
export const getTeacherAssignedCourseDetail = async (
  teacherId: string,
  courseId: string,
): Promise<TeacherCourse | null> => {
  if (!(await isTeacher(teacherId))) return null;
  return (await loadCourses(teacherId, courseId))[0] ?? null;
};
