import { notifyTeacherApplicationDecision } from "@/lib/email/notify";
import { JoinInputError } from "@/lib/join";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { BUCKET, STATUS_TEXT, TeacherApplicationError } from "@/lib/teacher-applications";

/**
 * Admin review of teacher applications. EVERY function here is for admins only: the callers (the admin routes and the
 * admin page) check the role on the server first, because the database connection bypasses row level security.
 */

export type ApplicationDecision = "under_review" | "accepted" | "declined";

interface DocumentInfo {
  fileName: string;
  size: number;
  type: string;
}

/** What an admin sees about one application. Storage paths are never included; documents open through the document route. */
export interface TeacherApplicationView {
  id: string;
  reference: string;
  status: string;
  statusText: string;
  submittedAt: string;
  userId: string | null;
  accountName: string;
  accountEmail: string;
  isTeacher: boolean;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  fields: string[];
  subjects: string;
  qualifications: string;
  motivation: string;
  cv: DocumentInfo | null;
  coverLetter: DocumentInfo | null;
  adminNotes: string | null;
  decisionMessage: string | null;
  reviewedAt: string | null;
}

type ApplicationRow = NonNullable<Awaited<ReturnType<typeof prisma.form_submissions.findFirst>>>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const docInfo = (value: unknown): DocumentInfo | null => {
  const d = (value ?? null) as Record<string, unknown> | null;
  if (!d || typeof d.path !== "string") return null;
  return { fileName: text(d.fileName) || "document", size: Number(d.size) || 0, type: text(d.type) };
};

const toView = (
  row: ApplicationRow,
  profile: { full_name: string | null; email: string } | undefined,
  teachers: Set<string>,
): TeacherApplicationView => {
  const data = (row.data ?? {}) as Record<string, unknown>;
  const documents = (data.documents ?? {}) as Record<string, unknown>;
  const review = (data.review ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    statusText: STATUS_TEXT[row.status] ?? row.status,
    submittedAt: row.created_at.toISOString(),
    userId: row.user_id,
    accountName: profile?.full_name ?? "",
    accountEmail: profile?.email ?? "",
    isTeacher: row.user_id ? teachers.has(row.user_id) : false,
    fullName: text(data.fullName) || row.name || "",
    email: text(data.email) || row.email || "",
    phone: text(data.phone),
    location: text(data.location),
    fields: Array.isArray(data.fields) ? data.fields.map(String) : [],
    subjects: text(data.subjects),
    qualifications: text(data.qualifications),
    motivation: text(data.motivation),
    cv: docInfo(documents.cv),
    coverLetter: docInfo(documents.coverLetter),
    adminNotes: row.admin_notes,
    decisionMessage: text(data.decisionMessage) || null,
    reviewedAt: typeof review.at === "string" ? review.at : null,
  };
};

const viewsFor = async (rows: ApplicationRow[]) => {
  const ids = [...new Set(rows.map((r) => r.user_id).filter((id): id is string => Boolean(id)))];
  const [profiles, roles] = await Promise.all([
    prisma.profiles.findMany({ where: { id: { in: ids } }, select: { id: true, full_name: true, email: true } }),
    prisma.user_roles.findMany({ where: { user_id: { in: ids }, role: "teacher" }, select: { user_id: true } }),
  ]);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const teachers = new Set(roles.map((r) => r.user_id));
  return rows.map((row) => toView(row, row.user_id ? byId.get(row.user_id) : undefined, teachers));
};

const STATUSES = ["submitted", "under_review", "accepted", "declined"] as const;

/** Newest first, at most 200, optionally one status. */
export const listTeacherApplications = async (status?: string | null) => {
  const rows = await prisma.form_submissions.findMany({
    where: {
      type: "teacher_application",
      ...(status && (STATUSES as readonly string[]).includes(status)
        ? { status: status as (typeof STATUSES)[number] }
        : {}),
    },
    orderBy: { created_at: "desc" },
    take: 200,
  });
  return viewsFor(rows);
};

export const getTeacherApplication = async (id: string) => {
  const row = await prisma.form_submissions.findFirst({ where: { id, type: "teacher_application" } });
  if (!row) return null;
  return (await viewsFor([row]))[0];
};

const DOCUMENT_KEYS = { cv: "cv", "cover-letter": "coverLetter" } as const;
export type DocumentKind = keyof typeof DOCUMENT_KEYS;
export const isDocumentKind = (value: unknown): value is DocumentKind =>
  typeof value === "string" && Object.hasOwn(DOCUMENT_KEYS, value);

const SIGNED_LINK_SECONDS = 90;

/**
 * A short-lived (90 second) download link for one of an application's documents. The path comes only from the saved
 * application row (never from the request) and must sit inside that application's own folder. The link is signed with
 * the admin's own session, so the storage rules (admins only) apply as well. Every use is written to the audit log.
 */
export const signTeacherApplicationDocument = async (adminId: string, id: string, kind: DocumentKind) => {
  const row = await prisma.form_submissions.findFirst({ where: { id, type: "teacher_application" } });
  if (!row || !row.user_id) return null;
  const data = (row.data ?? {}) as Record<string, unknown>;
  const documents = (data.documents ?? {}) as Record<string, { path?: unknown; fileName?: unknown } | undefined>;
  const entry = documents[DOCUMENT_KEYS[kind]];
  const path = typeof entry?.path === "string" ? entry.path : "";
  const prefix = `teacher-applications/${row.user_id}/${row.id}/`;
  if (!path || !path.startsWith(prefix) || path.includes("..") || !row.file_paths.includes(path)) return null;

  const supabase = await createClient();
  const { data: signed, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_LINK_SECONDS, { download: text(entry?.fileName) || true });
  if (error || !signed?.signedUrl) {
    console.error("[teacher-application] signing failed:", error?.message);
    return null;
  }
  await prisma.audit_log.create({
    data: {
      actor_id: adminId,
      action: "academy.teacher_application_document_viewed",
      target: `form_submissions:${row.id}`,
      details: { kind },
    },
  });
  return signed.signedUrl;
};

const cleanNote = (value: unknown, label: string, max: number) => {
  if (value === undefined || value === null) return undefined;
  const clean = String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (clean.length > max) throw new JoinInputError(`${label} is too long (maximum ${max} characters).`);
  return clean;
};

/**
 * Records an admin's decision. The application row is locked for the whole decision, so two admins cannot both decide
 * it, and an application that is already accepted or declined cannot be decided again. Approving gives the applicant
 * the teacher role in the same transaction (an existing role is left alone, never duplicated). Declining never grants it.
 * The applicant's email is sent after the decision is saved, and a mail problem never undoes it.
 */
export const decideTeacherApplication = async (
  admin: { id: string },
  id: string,
  input: { decision: unknown; adminNotes?: unknown; decisionMessage?: unknown },
) => {
  const decision = String(input.decision) as ApplicationDecision;
  if (!["under_review", "accepted", "declined"].includes(decision))
    throw new JoinInputError("Choose Approve, Decline or Mark under review.");
  const adminNotes = cleanNote(input.adminNotes, "Internal notes", 2000);
  const decisionMessage = cleanNote(input.decisionMessage, "Message to the applicant", 1000);

  const outcome = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      select id from form_submissions where id = ${id}::uuid and type = 'teacher_application' for update`;
    if (locked.length === 0) throw new TeacherApplicationError(404, "Application not found.");
    const row = await tx.form_submissions.findUniqueOrThrow({ where: { id } });

    if (row.user_id === admin.id)
      throw new TeacherApplicationError(403, "You cannot review your own application. Another admin must do it.");
    if (row.status === "accepted" || row.status === "declined" || row.status === "completed")
      throw new TeacherApplicationError(409, "This application has already been decided.");

    const data = (row.data ?? {}) as Record<string, unknown>;
    let roleGranted = false;
    if (decision === "accepted") {
      const gone = new TeacherApplicationError(409, "This applicant's account no longer exists, so it cannot be approved.");
      if (!row.user_id) throw gone;
      try {
        const created = await tx.user_roles.createMany({
          data: [{ user_id: row.user_id, role: "teacher" }],
          skipDuplicates: true,
        });
        roleGranted = created.count > 0;
      } catch (error) {
        if ((error as { code?: string }).code === "P2003") throw gone;
        throw error;
      }
    }

    const updated = await tx.form_submissions.update({
      where: { id },
      data: {
        status: decision,
        admin_notes: adminNotes !== undefined ? adminNotes : undefined,
        data: {
          ...data,
          ...(decisionMessage !== undefined ? { decisionMessage } : {}),
          // No reviewer id here: applicants can read their own row. Who decided is in the audit log.
          review: { decision, at: new Date().toISOString() },
        },
      },
    });

    const action = { under_review: "under_review", accepted: "approved", declined: "declined" }[decision];
    await tx.audit_log.create({
      data: {
        actor_id: admin.id,
        action: `academy.teacher_application_${action}`,
        target: `form_submissions:${id}`,
        details: { reference: row.reference, applicant: row.user_id },
      },
    });
    if (decision === "accepted")
      await tx.audit_log.create({
        data: {
          actor_id: admin.id,
          action: "academy.teacher_role_granted",
          target: row.user_id,
          details: { application: id, newlyGranted: roleGranted },
        },
      });
    return { saved: updated, to: text(data.email) || row.email || "", name: text(data.fullName) || row.name || "" };
  });

  if (decision !== "under_review") {
    try {
      await notifyTeacherApplicationDecision(
        id,
        outcome.to,
        outcome.name,
        decision === "accepted",
        text((outcome.saved.data as Record<string, unknown>).decisionMessage),
      );
    } catch (error) {
      console.error("[teacher-application] decision email failed:", error);
    }
  }
  return getTeacherApplication(id);
};
