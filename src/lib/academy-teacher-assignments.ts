import { prisma } from "@/lib/prisma";

/**
 * Which approved teachers are assigned to which published courses (table academy_course_teachers).
 * Admin only: every caller (the admin routes and page) checks the role on the server first, because the database
 * connection bypasses row level security. The database itself also requires the teacher role (a trigger on the table).
 */

export class AssignmentError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface AssignmentRow {
  courseId: string;
  courseTitle: string;
  courseStatus: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  memberId: string | null;
  assignedAt: string;
  assignedByName: string | null;
}

export interface TeacherOption {
  id: string;
  name: string;
  email: string;
  memberId: string | null;
}

export interface CourseOption {
  id: string;
  title: string;
  status: string;
  /** Only published courses can be given a teacher. */
  eligible: boolean;
}

const people = async (ids: string[]) => {
  const unique = [...new Set(ids)];
  const [profiles, memberships] = await Promise.all([
    prisma.profiles.findMany({ where: { id: { in: unique } }, select: { id: true, full_name: true, email: true } }),
    prisma.memberships.findMany({ where: { user_id: { in: unique } }, select: { user_id: true, member_id: true } }),
  ]);
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const memberById = new Map(memberships.map((m) => [m.user_id, m.member_id]));
  return (id: string) => ({
    name: profileById.get(id)?.full_name ?? "",
    email: profileById.get(id)?.email ?? "",
    memberId: memberById.get(id) ?? null,
  });
};

/** Current assignments, plus the teachers and courses an admin can choose from. */
export const getAdminTeacherAssignmentsData = async () => {
  const [assignments, teacherRoles, courses] = await Promise.all([
    prisma.academy_course_teachers.findMany({
      orderBy: [{ course_id: "asc" }, { created_at: "asc" }],
      include: { academy_courses: { select: { title: true, status: true } } },
    }),
    prisma.user_roles.findMany({ where: { role: "teacher" }, select: { user_id: true } }),
    prisma.academy_courses.findMany({
      orderBy: [{ position: "asc" }, { created_at: "asc" }],
      select: { id: true, title: true, status: true },
    }),
  ]);
  const lookup = await people([
    ...assignments.flatMap((a) => [a.teacher_id, ...(a.assigned_by ? [a.assigned_by] : [])]),
    ...teacherRoles.map((r) => r.user_id),
  ]);

  const rows: AssignmentRow[] = assignments.map((a) => {
    const teacher = lookup(a.teacher_id);
    return {
      courseId: a.course_id,
      courseTitle: a.academy_courses.title,
      courseStatus: a.academy_courses.status,
      teacherId: a.teacher_id,
      teacherName: teacher.name,
      teacherEmail: teacher.email,
      memberId: teacher.memberId,
      assignedAt: a.created_at.toISOString(),
      assignedByName: a.assigned_by ? lookup(a.assigned_by).name || lookup(a.assigned_by).email || null : null,
    };
  });
  const teachers: TeacherOption[] = teacherRoles
    .map((r) => ({ id: r.user_id, ...lookup(r.user_id) }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const courseOptions: CourseOption[] = courses.map((c) => ({
    id: c.id,
    title: c.title,
    status: c.status,
    eligible: c.status === "published",
  }));
  return { assignments: rows, teachers, courses: courseOptions };
};

/**
 * Gives an approved teacher a published course. The course must be published, the person must hold the teacher role,
 * and the same pairing cannot be added twice (409). Everything happens in one transaction with an audit entry.
 */
export const assignTeacherToCourse = async (input: { courseId: unknown; teacherId: unknown; adminId: string }) => {
  const courseId = typeof input.courseId === "string" ? input.courseId.trim() : "";
  const teacherId = typeof input.teacherId === "string" ? input.teacherId.trim() : "";
  if (!courseId || !teacherId) throw new AssignmentError(400, "Choose a course and a teacher.");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(teacherId))
    throw new AssignmentError(400, "That teacher was not found.");

  try {
    await prisma.$transaction(async (tx) => {
      const course = await tx.academy_courses.findUnique({
        where: { id: courseId },
        select: { id: true, title: true, status: true },
      });
      if (!course) throw new AssignmentError(404, "That course was not found.");
      if (course.status !== "published")
        throw new AssignmentError(
          400,
          "Teachers can only be assigned to published courses. Publish the course first (draft and coming-soon courses cannot have teachers).",
        );

      const role = await tx.user_roles.findUnique({
        where: { user_id_role: { user_id: teacherId, role: "teacher" } },
        select: { user_id: true },
      });
      if (!role)
        throw new AssignmentError(400, "That person is not an approved teacher. Approve their teacher application first.");

      const existing = await tx.academy_course_teachers.findUnique({
        where: { course_id_teacher_id: { course_id: courseId, teacher_id: teacherId } },
        select: { course_id: true },
      });
      if (existing) throw new AssignmentError(409, "This teacher is already assigned to this course.");

      await tx.academy_course_teachers.create({
        data: { course_id: courseId, teacher_id: teacherId, assigned_by: input.adminId },
      });
      const teacher = await tx.profiles.findUnique({ where: { id: teacherId }, select: { email: true } });
      await tx.audit_log.create({
        data: {
          actor_id: input.adminId,
          action: "academy.teacher_assigned",
          target: `${courseId}:${teacherId}`,
          details: { courseId, courseTitle: course.title, teacherId, teacherEmail: teacher?.email ?? null },
        },
      });
    });
  } catch (error) {
    if (error instanceof AssignmentError) throw error;
    // Two admins pressing Assign together: the table's primary key refuses the second one.
    if ((error as { code?: string }).code === "P2002")
      throw new AssignmentError(409, "This teacher is already assigned to this course.");
    throw error;
  }
};

/** Takes a teacher off a course (404 if they were not assigned). Their past revisions stay on record. */
export const removeTeacherFromCourse = async (input: { courseId: unknown; teacherId: unknown; adminId: string }) => {
  const courseId = typeof input.courseId === "string" ? input.courseId.trim() : "";
  const teacherId = typeof input.teacherId === "string" ? input.teacherId.trim() : "";
  if (!courseId || !teacherId) throw new AssignmentError(400, "Choose a course and a teacher.");

  await prisma.$transaction(async (tx) => {
    const existing = await tx.academy_course_teachers.findUnique({
      where: { course_id_teacher_id: { course_id: courseId, teacher_id: teacherId } },
      include: { academy_courses: { select: { title: true } } },
    });
    if (!existing) throw new AssignmentError(404, "That assignment was not found.");
    await tx.academy_course_teachers.delete({
      where: { course_id_teacher_id: { course_id: courseId, teacher_id: teacherId } },
    });
    const teacher = await tx.profiles.findUnique({ where: { id: teacherId }, select: { email: true } });
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.teacher_unassigned",
        target: `${courseId}:${teacherId}`,
        details: {
          courseId,
          courseTitle: existing.academy_courses.title,
          teacherId,
          teacherEmail: teacher?.email ?? null,
        },
      },
    });
  });
};
