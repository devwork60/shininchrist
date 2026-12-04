import { createHash } from "node:crypto";
import { JoinInputError } from "@/lib/join";
import { prisma } from "@/lib/prisma";
import type { AcademyCourse, CourseStatus } from "@/lib/site-content-schema";

/**
 * Academy courses and lessons now live in the academy_courses / academy_lessons tables (migration 0010). This file
 * turns those rows back into the AcademyCourse shape the pages already use, and saves the admin editor's list into
 * the tables. Resources and assignments stay JSON on the course (assignment submissions refer to their ids).
 *
 * The old copy in site_content (key "academy_courses") is no longer read or written once the tables hold courses.
 * It is left exactly as it was at the backfill, as a snapshot to roll back to.
 *
 * Saving is protected against overwriting someone else's work: the editor remembers a "version" of everything it
 * loaded, and a save is refused (AcademyConflictError, HTTP 409) if anything has changed in the database since,
 * for example a lesson revision that a teacher submitted and an admin approved while the editor was open.
 */

/** The editor's copy is out of date: something changed in the database after the page was loaded. Nothing is saved. */
export class AcademyConflictError extends Error {}

const CONFLICT_MESSAGE =
  "The courses were changed after you opened this page (by another admin, or a teacher's lesson revision was approved). " +
  "Nothing was saved. Reload the page to see the latest courses, then make your changes again.";

type RowsWithLessons = Awaited<ReturnType<typeof loadRows>>;

const loadRows = () =>
  prisma.academy_courses.findMany({
    orderBy: [{ position: "asc" }, { created_at: "asc" }],
    include: {
      academy_lessons: { orderBy: [{ position: "asc" }, { created_at: "asc" }] },
    },
  });

/**
 * A short fingerprint of every course and lesson as stored: ids, last-change times and each lesson's content_version.
 * It changes whenever anything is added, removed, edited, reordered or approved, so it is compared before a save.
 */
const versionOf = (rows: RowsWithLessons) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        [...rows]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((course) => [
            course.id,
            course.updated_at.getTime(),
            [...course.academy_lessons]
              .sort((a, b) => a.id.localeCompare(b.id))
              .map((lesson) => [lesson.id, lesson.updated_at.getTime(), lesson.content_version]),
          ]),
      ),
    )
    .digest("hex")
    .slice(0, 32);

const toCourses = (rows: RowsWithLessons): AcademyCourse[] =>
  rows.map((row) => ({
    id: row.id,
    title: row.title,
    field: row.field,
    summary: row.summary,
    description: row.description,
    image: row.image,
    imageAlt: row.image_alt,
    level: row.level,
    duration: row.duration,
    status: row.status as CourseStatus,
    lessons: row.academy_lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      content: lesson.content,
      videoUrl: lesson.video_url,
    })),
    resources: row.resources as unknown as AcademyCourse["resources"],
    assignments: row.assignments as unknown as AcademyCourse["assignments"],
  }));

/**
 * The courses with their lessons, in the order the admin arranged them. Returns null when nothing was ever saved
 * anywhere (so the pages show the built-in "coming soon" subjects). Throws if the database cannot be reached.
 */
export const readAcademyCourses = async (): Promise<AcademyCourse[] | null> => (await readAcademyEditorState()).courses;

/**
 * Straight from the database (never from the page cache), for the admin editor: the courses, the version token the
 * editor must send back when saving, and each lesson's current content version ("courseId/lessonId" -> number).
 */
export const readAcademyEditorState = async () => {
  const rows = await loadRows();
  let courses: AcademyCourse[] | null;
  if (rows.length === 0) {
    // No rows: either nothing was ever saved (use the defaults) or an admin deleted every course (show none).
    const legacy = await prisma.site_content.findUnique({ where: { key: "academy_courses" }, select: { key: true } });
    courses = legacy ? [] : null;
  } else {
    courses = toCourses(rows);
  }
  const lessonVersions: Record<string, number> = {};
  for (const course of rows)
    for (const lesson of course.academy_lessons) lessonVersions[`${course.id}/${lesson.id}`] = lesson.content_version;
  return { courses, version: versionOf(rows), lessonVersions };
};

/** Same JSON with keys in a fixed order (the database may return keys in a different order). */
const canon = (value: unknown): string =>
  JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/** A foreign-key refusal from the database (a course or lesson that still has enrolments, classes, revisions or progress). */
const isForeignKeyRefusal = (error: unknown) => {
  const e = error as {
    code?: string;
    message?: string;
    meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
    cause?: { originalCode?: string; code?: string };
  };
  return (
    e?.code === "P2003" ||
    e?.meta?.driverAdapterError?.cause?.originalCode === "23503" ||
    e?.cause?.originalCode === "23503" ||
    e?.cause?.code === "23503" ||
    /foreign key constraint|23503/i.test(e?.message ?? "")
  );
};

const PROTECTED_MESSAGE =
  "A course or lesson that already has enrolments, live classes, teacher revisions or learner progress cannot be deleted. " +
  "Nothing was saved. Set the course to Draft to hide it instead, then save again.";

/**
 * Saves the admin editor's whole list (already validated by sanitize) into the tables in ONE transaction: it either
 * all saves or nothing does. Positions come from the list order. Only rows that really changed are rewritten.
 *
 * Before writing, every course and lesson row is locked and the database's current version is compared with the one
 * the editor loaded (expectedVersion). If they differ (another admin saved, or a teacher revision was approved in
 * the meantime), nothing is written and AcademyConflictError is thrown. The new version is returned for the next save.
 * Deleting something the database protects (see migration 0010) gives a clear message and saves nothing.
 */
export const saveAcademyCourses = async (
  adminId: string,
  courses: AcademyCourse[],
  expectedVersion: string | undefined,
) => {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // One save at a time, and nobody can change these rows (for example approve a revision) while this runs.
        // $executeRaw, not $queryRaw: the lock function returns `void`, which the database driver cannot read back.
        await tx.$executeRaw`select pg_advisory_xact_lock(hashtext('academy_courses_save'))`;
        await tx.$queryRaw`select id from academy_courses for no key update`;
        await tx.$queryRaw`select id from academy_lessons for no key update`;

        const existing = await tx.academy_courses.findMany({ include: { academy_lessons: true } });
        if (!expectedVersion || versionOf(existing) !== expectedVersion) throw new AcademyConflictError(CONFLICT_MESSAGE);

        const byId = new Map(existing.map((course) => [course.id, course]));
        const keep = new Set(courses.map((course) => course.id));

        for (const course of existing) {
          if (!keep.has(course.id)) await tx.academy_courses.delete({ where: { id: course.id } });
        }

        for (const [index, course] of courses.entries()) {
          const data = {
            title: course.title,
            field: course.field,
            summary: course.summary,
            description: course.description,
            image: course.image,
            image_alt: course.imageAlt,
            level: course.level,
            duration: course.duration,
            status: course.status,
            position: index,
            resources: course.resources as unknown as object[],
            assignments: course.assignments as unknown as object[],
          };
          const row = byId.get(course.id);
          if (!row) {
            await tx.academy_courses.create({ data: { id: course.id, ...data, created_by: adminId } });
          } else if (
            row.title !== data.title || row.field !== data.field || row.summary !== data.summary ||
            row.description !== data.description || row.image !== data.image || row.image_alt !== data.image_alt ||
            row.level !== data.level || row.duration !== data.duration || row.status !== data.status ||
            row.position !== data.position || canon(row.resources) !== canon(data.resources) ||
            canon(row.assignments) !== canon(data.assignments)
          ) {
            await tx.academy_courses.update({ where: { id: course.id }, data });
          }

          const haveLessons = new Map((row?.academy_lessons ?? []).map((lesson) => [lesson.id, lesson]));
          const keepLessons = new Set(course.lessons.map((lesson) => lesson.id));
          for (const lesson of haveLessons.values()) {
            if (!keepLessons.has(lesson.id))
              await tx.academy_lessons.delete({ where: { course_id_id: { course_id: course.id, id: lesson.id } } });
          }
          for (const [position, lesson] of course.lessons.entries()) {
            const lessonData = {
              title: lesson.title,
              summary: lesson.summary,
              content: lesson.content,
              video_url: lesson.videoUrl,
              position,
            };
            const current = haveLessons.get(lesson.id);
            if (!current) {
              await tx.academy_lessons.create({ data: { id: lesson.id, course_id: course.id, ...lessonData } });
            } else if (
              current.title !== lessonData.title || current.summary !== lessonData.summary ||
              current.content !== lessonData.content || current.video_url !== lessonData.video_url ||
              current.position !== lessonData.position
            ) {
              await tx.academy_lessons.update({
                where: { course_id_id: { course_id: course.id, id: lesson.id } },
                data: lessonData,
              });
            }
          }
        }

        const after = await tx.academy_courses.findMany({ include: { academy_lessons: true } });
        const lessonVersions: Record<string, number> = {};
        for (const course of after)
          for (const lesson of course.academy_lessons) lessonVersions[`${course.id}/${lesson.id}`] = lesson.content_version;
        return { version: versionOf(after), lessonVersions };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (isForeignKeyRefusal(error)) throw new JoinInputError(PROTECTED_MESSAGE);
    throw error;
  }
};
