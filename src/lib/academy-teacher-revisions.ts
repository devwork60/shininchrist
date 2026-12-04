import { prisma } from "@/lib/prisma";

/**
 * A teacher's lesson submissions. Teachers NEVER write to academy_lessons or academy_courses: everything they send is
 * stored as a PENDING row in academy_lesson_revisions, and the published lesson stays exactly as it was until an
 * administrator approves it (a later step). The database has its own guard on that table as well (teacher role,
 * course assignment, pending-only, version check); the checks here give clear messages first.
 *
 * Callers must have passed requireTeacher() (signed in, holds the teacher role). The assignment is checked here.
 */

export class RevisionError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const MAX_PENDING_NEW_LESSONS_PER_COURSE = 10;
const MAX_REVISIONS_PER_DAY = 30;

const clean = (value: unknown, label: string, max: number, required: boolean, keepLines = false) => {
  const raw = typeof value === "string" ? value : value == null ? "" : String(value);
  const text = raw
    .replace(keepLines ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (required && !text) throw new RevisionError(400, `${label} is required.`);
  if (text.length > max) throw new RevisionError(400, `${label} is too long (maximum ${max} characters).`);
  return text;
};

/** A full web address (https://…) or nothing, like the admin lesson editor. */
const webUrl = (value: unknown) => {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  if (raw.length > 400 || !/^https?:\/\/[^\s]+$/i.test(raw))
    throw new RevisionError(400, "Video address: use a full web address starting with https://");
  try {
    new URL(raw);
  } catch {
    throw new RevisionError(400, "Video address: that web address is not valid.");
  }
  return raw;
};

export interface RevisionInput {
  lessonId?: unknown;
  baseContentVersion?: unknown;
  title?: unknown;
  summary?: unknown;
  content?: unknown;
  videoUrl?: unknown;
  position?: unknown;
}

/** 404 unless this teacher is assigned to this course. The same answer as a course that does not exist. */
const assertAssigned = async (
  db: Pick<typeof prisma, "academy_course_teachers">,
  teacherId: string,
  courseId: string,
) => {
  const row = await db.academy_course_teachers.findUnique({
    where: { course_id_teacher_id: { course_id: courseId, teacher_id: teacherId } },
    select: { course_id: true },
  });
  if (!row) throw new RevisionError(404, "Course not found.");
};

export const createTeacherLessonRevision = async (teacherId: string, courseId: string, input: RevisionInput) => {
  // Validate the text first (cheap), then everything that needs the database.
  const title = clean(input.title, "Lesson title", 120, true);
  const summary = clean(input.summary, "Summary", 300, false);
  const content = clean(input.content, "Lesson text", 20000, false, true);
  const videoUrl = webUrl(input.videoUrl);
  let position: number | null = null;
  if (input.position !== undefined && input.position !== null && input.position !== "") {
    const n = Number(input.position);
    if (!Number.isInteger(n) || n < 0 || n > 1000) throw new RevisionError(400, "Position must be a whole number from 0 to 1000.");
    position = n;
  }
  const lessonId = typeof input.lessonId === "string" && input.lessonId.trim() ? input.lessonId.trim() : null;
  if (lessonId !== null && !/^[a-z0-9-]{1,120}$/.test(lessonId)) throw new RevisionError(404, "That lesson was not found.");

  try {
    return await prisma.$transaction(async (tx) => {
      // One submission at a time per teacher and course, so the limits below cannot be raced.
      // $executeRaw: the lock function returns `void`, which the database driver cannot read back.
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${`revision:${teacherId}:${courseId}`}))`;

      await assertAssigned(tx, teacherId, courseId);
      const course = await tx.academy_courses.findUnique({ where: { id: courseId }, select: { status: true } });
      if (!course) throw new RevisionError(404, "Course not found.");
      if (course.status !== "published")
        throw new RevisionError(400, "Lessons can only be submitted to a published course.");

      const today = await tx.academy_lesson_revisions.count({
        where: { teacher_id: teacherId, created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      });
      if (today >= MAX_REVISIONS_PER_DAY)
        throw new RevisionError(429, "You have sent a lot of lessons today. Please try again tomorrow.");

      let baseContentVersion: number | null = null;
      if (lessonId === null) {
        // Case A: a proposed NEW lesson.
        const open = await tx.academy_lesson_revisions.count({
          where: { teacher_id: teacherId, course_id: courseId, lesson_id: null, status: "pending" },
        });
        if (open >= MAX_PENDING_NEW_LESSONS_PER_COURSE)
          throw new RevisionError(
            429,
            `You already have ${MAX_PENDING_NEW_LESSONS_PER_COURSE} new lessons waiting for review in this course. Please wait for a decision or withdraw one.`,
          );
      } else {
        // Case B: a proposed EDIT of an existing lesson of this course.
        const lesson = await tx.academy_lessons.findUnique({
          where: { course_id_id: { course_id: courseId, id: lessonId } },
          select: { title: true, summary: true, content: true, video_url: true, content_version: true },
        });
        if (!lesson) throw new RevisionError(404, "That lesson was not found.");
        const claimed = Number(input.baseContentVersion);
        if (!Number.isInteger(claimed) || claimed !== lesson.content_version)
          throw new RevisionError(
            409,
            "This lesson was changed after you opened it. The latest version is shown now. Please check it and send your edit again.",
          );
        const pending = await tx.academy_lesson_revisions.findFirst({
          where: { course_id: courseId, lesson_id: lessonId, status: "pending" },
          select: { teacher_id: true },
        });
        if (pending)
          throw new RevisionError(
            409,
            pending.teacher_id === teacherId
              ? "You already have an edit of this lesson waiting for review. Withdraw it first, then send a new one."
              : "Another edit of this lesson is already waiting for review. Please try again after it has been decided.",
          );
        if (
          lesson.title === title &&
          lesson.summary === summary &&
          lesson.content === content &&
          lesson.video_url === videoUrl
        )
          throw new RevisionError(400, "You have not changed anything in this lesson.");
        baseContentVersion = lesson.content_version;
      }

      const revision = await tx.academy_lesson_revisions.create({
        data: {
          course_id: courseId,
          lesson_id: lessonId,
          teacher_id: teacherId,
          title,
          summary,
          content,
          video_url: videoUrl,
          position,
          base_content_version: baseContentVersion,
          status: "pending",
        },
        select: { id: true },
      });
      await tx.audit_log.create({
        data: {
          actor_id: teacherId,
          action: "academy.lesson_revision_submitted",
          target: `academy_lesson_revisions:${revision.id}`,
          details: { courseId, lessonId, kind: lessonId ? "edit" : "new" },
        },
      });
      return { id: revision.id };
    });
  } catch (error) {
    if (error instanceof RevisionError) throw error;
    // The table allows only one pending revision per lesson: a second one arriving at the same moment is refused here.
    if ((error as { code?: string }).code === "P2002")
      throw new RevisionError(409, "An edit of this lesson is already waiting for review.");
    throw error;
  }
};

/** Withdraws one of the teacher's OWN pending revisions. A decided or already-withdrawn revision cannot be changed. */
export const withdrawTeacherLessonRevision = async (teacherId: string, courseId: string, revisionId: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(revisionId))
    throw new RevisionError(404, "Submission not found.");

  await prisma.$transaction(async (tx) => {
    await assertAssigned(tx, teacherId, courseId);
    const revision = await tx.academy_lesson_revisions.findFirst({
      where: { id: revisionId, course_id: courseId, teacher_id: teacherId },
      select: { id: true, status: true, lesson_id: true },
    });
    if (!revision) throw new RevisionError(404, "Submission not found.");
    // The status condition is part of the update itself, so a decision made a moment ago is never overwritten.
    const changed = await tx.academy_lesson_revisions.updateMany({
      where: { id: revisionId, teacher_id: teacherId, status: "pending" },
      data: { status: "withdrawn" },
    });
    if (changed.count === 0)
      throw new RevisionError(409, "This submission has already been decided or withdrawn.");
    await tx.audit_log.create({
      data: {
        actor_id: teacherId,
        action: "academy.lesson_revision_withdrawn",
        target: `academy_lesson_revisions:${revisionId}`,
        details: { courseId, lessonId: revision.lesson_id },
      },
    });
  });
};
