import { prisma } from "@/lib/prisma";

/**
 * Live classes: an administrator schedules a session on an EXTERNAL meeting service (Zoom, Google Meet, YouTube Live,
 * ...) and pastes its https link here. No video is hosted by the website, and no provider account is connected.
 * Admin only: the admin routes and page check the role on the server first (the database connection bypasses row level
 * security). Who may SEE a class and its link is decided elsewhere: assigned teachers (academy-teacher-dashboard.ts)
 * and active learners with an active membership (academy-learner-dashboard.ts). The public course pages never show it.
 */

export class LiveClassError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type LiveStatus = "scheduled" | "completed" | "cancelled";

export interface AdminLiveClass {
  id: string;
  course: { id: string; title: string; status: string };
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  provider: string;
  joinUrl: string;
  recordingUrl: string;
  status: LiveStatus;
  createdBy: string | null;
  attendanceCount: number;
}

/** Allowed status changes. A completed class is final (its recording link can still be added). */
const TRANSITIONS: Record<LiveStatus, LiveStatus[]> = {
  scheduled: ["completed", "cancelled"],
  cancelled: ["scheduled"],
  completed: [],
};

const text = (value: unknown, label: string, max: number, required: boolean) => {
  const t = (typeof value === "string" ? value : "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (required && !t) throw new LiveClassError(400, `${label} is required.`);
  if (t.length > max) throw new LiveClassError(400, `${label} is too long (maximum ${max} characters).`);
  return t;
};

/** An https web address only (no http, javascript: or other schemes). Empty is allowed only when not required. */
const httpsUrl = (value: unknown, label: string, required: boolean) => {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) {
    if (required) throw new LiveClassError(400, `${label} is required.`);
    return "";
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new LiveClassError(400, `${label}: that web address is not valid.`);
  }
  if (url.protocol !== "https:" || raw.length > 500 || /\s/.test(raw))
    throw new LiveClassError(400, `${label}: use a full web address starting with https://`);
  return url.toString();
};

const time = (value: unknown, label: string) => {
  const d = typeof value === "string" && value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw new LiveClassError(400, `${label}: choose a valid date and time.`);
  return d;
};

const ORDER_CHECK = (startsAt: Date, endsAt: Date) => {
  if (endsAt.getTime() <= startsAt.getTime()) throw new LiveClassError(400, "The end time must be after the start time.");
  if (endsAt.getTime() - startsAt.getTime() > 12 * 60 * 60 * 1000)
    throw new LiveClassError(400, "A live class cannot be longer than 12 hours.");
};

/** Every class (newest start first, at most 300), optionally for one course. */
export const getAdminLiveClasses = async (courseId?: string | null): Promise<AdminLiveClass[]> => {
  const rows = await prisma.academy_live_classes.findMany({
    where: courseId ? { course_id: courseId } : {},
    orderBy: { starts_at: "desc" },
    take: 300,
    include: {
      academy_courses: { select: { id: true, title: true, status: true } },
      _count: { select: { academy_attendance: true } },
    },
  });
  const creators = [...new Set(rows.map((r) => r.created_by).filter((id): id is string => Boolean(id)))];
  const profiles = await prisma.profiles.findMany({
    where: { id: { in: creators } },
    select: { id: true, full_name: true, email: true },
  });
  const nameOf = new Map(profiles.map((p) => [p.id, p.full_name || p.email]));
  return rows.map((r) => ({
    id: r.id,
    course: r.academy_courses,
    title: r.title,
    description: r.description,
    startsAt: r.starts_at.toISOString(),
    endsAt: r.ends_at.toISOString(),
    provider: r.provider,
    joinUrl: r.join_url,
    recordingUrl: r.recording_url,
    status: r.status,
    createdBy: r.created_by ? (nameOf.get(r.created_by) ?? null) : null,
    attendanceCount: r._count.academy_attendance,
  }));
};

/** The courses an admin can schedule for (all of them; unpublished ones are labelled in the form). */
export const getLiveClassCourseOptions = () =>
  prisma.academy_courses.findMany({
    orderBy: [{ position: "asc" }, { created_at: "asc" }],
    select: { id: true, title: true, status: true },
  });

export const createLiveClass = async (input: {
  courseId: unknown;
  title: unknown;
  description?: unknown;
  provider?: unknown;
  startsAt: unknown;
  endsAt: unknown;
  joinUrl: unknown;
  adminId: string;
}) => {
  const courseId = typeof input.courseId === "string" ? input.courseId : "";
  const course = courseId
    ? await prisma.academy_courses.findUnique({ where: { id: courseId }, select: { id: true, title: true } })
    : null;
  if (!course) throw new LiveClassError(404, "That course was not found.");
  const title = text(input.title, "Title", 150, true);
  const description = text(input.description, "Description", 2000, false);
  const provider = text(input.provider, "Meeting service", 60, false);
  const startsAt = time(input.startsAt, "Start");
  const endsAt = time(input.endsAt, "End");
  ORDER_CHECK(startsAt, endsAt);
  const joinUrl = httpsUrl(input.joinUrl, "Meeting link", true);

  return prisma.$transaction(async (tx) => {
    const row = await tx.academy_live_classes.create({
      data: {
        course_id: course.id,
        title,
        description,
        provider,
        starts_at: startsAt,
        ends_at: endsAt,
        join_url: joinUrl,
        status: "scheduled",
        created_by: input.adminId,
      },
      select: { id: true },
    });
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: "academy.live_class_created",
        target: `academy_live_classes:${row.id}`,
        details: { courseId: course.id, courseTitle: course.title, title, startsAt: startsAt.toISOString() },
      },
    });
    return row;
  });
};

/**
 * Edits a class and/or changes its status. Only the fields sent are changed. Status changes follow TRANSITIONS; a
 * recording link may be added to a completed class; the meeting link cannot be removed.
 */
export const updateLiveClass = async (input: {
  classId: string;
  title?: unknown;
  description?: unknown;
  provider?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  joinUrl?: unknown;
  recordingUrl?: unknown;
  status?: unknown;
  adminId: string;
}) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.classId))
    throw new LiveClassError(404, "Live class not found.");

  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      select id from academy_live_classes where id = ${input.classId}::uuid for update`;
    if (locked.length === 0) throw new LiveClassError(404, "Live class not found.");
    const current = await tx.academy_live_classes.findUniqueOrThrow({ where: { id: input.classId } });

    const data: {
      title?: string;
      description?: string;
      provider?: string;
      starts_at?: Date;
      ends_at?: Date;
      join_url?: string;
      recording_url?: string;
      status?: LiveStatus;
    } = {};
    const has = (v: unknown) => v !== undefined;
    if (has(input.title)) data.title = text(input.title, "Title", 150, true);
    if (has(input.description)) data.description = text(input.description, "Description", 2000, false);
    if (has(input.provider)) data.provider = text(input.provider, "Meeting service", 60, false);
    if (has(input.startsAt)) data.starts_at = time(input.startsAt, "Start");
    if (has(input.endsAt)) data.ends_at = time(input.endsAt, "End");
    if (has(input.joinUrl)) data.join_url = httpsUrl(input.joinUrl, "Meeting link", true);
    if (has(input.recordingUrl)) data.recording_url = httpsUrl(input.recordingUrl, "Recording link", false);
    if (data.starts_at || data.ends_at) ORDER_CHECK(data.starts_at ?? current.starts_at, data.ends_at ?? current.ends_at);

    let statusChanged = false;
    if (has(input.status) && input.status !== current.status) {
      const next = String(input.status) as LiveStatus;
      if (!TRANSITIONS[current.status].includes(next))
        throw new LiveClassError(409, `A ${current.status} class cannot be changed to ${next}.`);
      data.status = next;
      statusChanged = true;
    }
    if (current.status === "completed" && Object.keys(data).some((k) => k !== "recording_url"))
      throw new LiveClassError(409, "This class is completed. Only its recording link can still be changed.");
    if (Object.keys(data).length === 0) throw new LiveClassError(400, "Nothing to change.");

    await tx.academy_live_classes.update({ where: { id: current.id }, data });
    await tx.audit_log.create({
      data: {
        actor_id: input.adminId,
        action: statusChanged ? "academy.live_class_status_changed" : "academy.live_class_updated",
        target: `academy_live_classes:${current.id}`,
        details: {
          courseId: current.course_id,
          fields: Object.keys(data),
          ...(statusChanged ? { from: current.status, to: data.status } : {}),
        },
      },
    });
  });
};
