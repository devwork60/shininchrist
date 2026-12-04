import { isActiveMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * A learner ticks lessons as completed. A row in academy_lesson_progress means "completed" (completed_at is when).
 * Only the signed-in member, for their OWN enrolment, while that enrolment is active and their membership is active.
 * Progress is never deleted when an enrolment is withdrawn, rejected or re-requested (nothing here runs then); the only
 * removal is the learner unticking a lesson themselves while enrolled. No quizzes, grades or certificates.
 */

export class ProgressError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ProgressSummary {
  completedCount: number;
  totalLessons: number;
  percent: number;
  completedLessonIds: string[];
}

export const setLessonCompletion = async (input: {
  userId: string;
  courseId: string;
  lessonId: string;
  completed: unknown;
}): Promise<ProgressSummary> => {
  if (typeof input.completed !== "boolean") throw new ProgressError(400, "Say whether the lesson is completed.");
  if (!(await isActiveMember(input.userId)))
    throw new ProgressError(403, "Your membership is not active, so progress cannot be saved right now.");

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.academy_enrollments.findUnique({
      where: { course_id_user_id: { course_id: input.courseId, user_id: input.userId } },
      select: { id: true, status: true },
    });
    if (!enrollment) throw new ProgressError(404, "You are not enrolled in that course.");
    if (enrollment.status !== "active")
      throw new ProgressError(403, "Progress can only be saved while your enrollment is active.");

    const lesson = await tx.academy_lessons.findUnique({
      where: { course_id_id: { course_id: input.courseId, id: input.lessonId } },
      select: { id: true },
    });
    if (!lesson) throw new ProgressError(404, "That lesson was not found.");

    const key = { enrollment_id_lesson_id: { enrollment_id: enrollment.id, lesson_id: lesson.id } };
    if (input.completed) {
      // Idempotent: one row per learner and lesson, and the first completion time is kept.
      await tx.academy_lesson_progress.upsert({
        where: key,
        create: { enrollment_id: enrollment.id, lesson_id: lesson.id, course_id: input.courseId },
        update: {},
      });
    } else {
      await tx.academy_lesson_progress.deleteMany({ where: { enrollment_id: enrollment.id, lesson_id: lesson.id } });
    }

    const [lessons, done] = await Promise.all([
      tx.academy_lessons.findMany({ where: { course_id: input.courseId }, select: { id: true } }),
      tx.academy_lesson_progress.findMany({ where: { enrollment_id: enrollment.id }, select: { lesson_id: true } }),
    ]);
    const existing = new Set(lessons.map((l) => l.id));
    const completedLessonIds = done.map((d) => d.lesson_id).filter((id) => existing.has(id));
    const totalLessons = lessons.length;
    return {
      completedCount: completedLessonIds.length,
      totalLessons,
      percent: totalLessons === 0 ? 0 : Math.round((completedLessonIds.length / totalLessons) * 100),
      completedLessonIds,
    };
  });
};
