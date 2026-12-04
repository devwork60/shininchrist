import { inflateRawSync } from "node:zlib";
import { FIELDS } from "@/constant/academyData";
import type { Prisma } from "@/generated/prisma/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { alertAdmins } from "@/lib/email/deliver";
import { JoinInputError } from "@/lib/join";
import { prisma } from "@/lib/prisma";

/**
 * Teacher applications: a signed-in person (an active membership is NOT needed) sends their details with a CV and a
 * cover letter. Everything is stored as a form_submissions row of type 'teacher_application'; the two documents go to
 * the PRIVATE "submissions" bucket. Submitting never gives anyone the teacher role: only an admin does that, later.
 *
 * Statuses (submission_status): submitted and under_review are "open"; accepted / declined / completed are finished.
 * A person with an open application, or who already holds the teacher role, cannot apply again. After a declined
 * application they can apply again.
 */

export class TeacherApplicationError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const BUCKET = "submissions";
const OPEN_STATUSES = ["submitted", "under_review"] as const;
/** Vercel rejects request bodies over about 4.5 MB, and both files travel in one request, so each stays at 2 MB. */
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
const MAX_APPLICATIONS_PER_DAY = 3;

const DOCUMENT_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
type Extension = keyof typeof DOCUMENT_TYPES;

// ---------------------------------------------------------------- file inspection

function bad(label: string, why = ""): never {
  throw new JoinInputError(`${label}: ${why || "this is not a valid PDF or Word (.docx) file."}`);
}

/** PDFs: the real header, and no scripts or launch actions written in plain text. */
const inspectPdf = (buf: Buffer, label: string) => {
  if (buf.length < 8 || buf.toString("latin1", 0, 5) !== "%PDF-") bad(label);
  const text = buf.toString("latin1");
  if (/\/(JavaScript|Launch|EmbeddedFile|RichMedia)\b|\/JS\s*[(<\/]/.test(text))
    bad(label, "PDFs with scripts or embedded files are not accepted. Please export a plain PDF.");
};

const ZIP_LOCAL = 0x04034b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_END = 0x06054b50;

/**
 * Word (.docx) is a zip archive. Read its file list and check it is a real, macro-free Word document:
 * the zip header, [Content_Types].xml declaring a Word document (not a macro-enabled one), word/document.xml present,
 * no macro project, no embedded objects / ActiveX, no encrypted or path-escaping entries, and a sane size.
 */
const inspectDocx = (buf: Buffer, label: string) => {
  try {
    if (buf.length < 22 || buf.readUInt32LE(0) !== ZIP_LOCAL) bad(label);
    let end = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
      if (buf.readUInt32LE(i) === ZIP_END) {
        end = i;
        break;
      }
    }
    if (end < 0) bad(label);
    const total = buf.readUInt16LE(end + 10);
    const centralSize = buf.readUInt32LE(end + 12);
    const centralOffset = buf.readUInt32LE(end + 16);
    if (total === 0 || total > 3000 || centralOffset + centralSize > buf.length) bad(label);

    const names = new Set<string>();
    let contentTypes: { offset: number; size: number; method: number } | null = null;
    let uncompressed = 0;
    let p = centralOffset;
    for (let n = 0; n < total; n++) {
      if (p + 46 > buf.length || buf.readUInt32LE(p) !== ZIP_CENTRAL) bad(label);
      const flags = buf.readUInt16LE(p + 8);
      const method = buf.readUInt16LE(p + 10);
      const compressed = buf.readUInt32LE(p + 20);
      const size = buf.readUInt32LE(p + 24);
      const nameLength = buf.readUInt16LE(p + 28);
      const extraLength = buf.readUInt16LE(p + 30);
      const commentLength = buf.readUInt16LE(p + 32);
      const offset = buf.readUInt32LE(p + 42);
      const name = buf.toString("utf8", p + 46, p + 46 + nameLength);
      p += 46 + nameLength + extraLength + commentLength;

      if (flags & 1) bad(label, "password-protected files are not accepted.");
      if (compressed === 0xffffffff || size === 0xffffffff) bad(label);
      if (name.includes("..") || name.startsWith("/") || name.includes("\\")) bad(label);
      uncompressed += size;
      if (uncompressed > 100 * 1024 * 1024) bad(label, "the file expands to an unreasonable size.");
      const lower = name.toLowerCase();
      if (lower.includes("vbaproject") || lower.includes("vbadata"))
        bad(label, "documents with macros are not accepted. Please save it as a plain .docx or a PDF.");
      if (lower.startsWith("word/embeddings/") || lower.startsWith("word/activex/"))
        bad(label, "documents with embedded objects are not accepted. Please export a PDF instead.");
      names.add(lower);
      if (name === "[Content_Types].xml") contentTypes = { offset, size: compressed, method };
    }
    if (!contentTypes || !names.has("word/document.xml")) bad(label);

    const { offset, size, method } = contentTypes;
    if (offset + 30 > buf.length || buf.readUInt32LE(offset) !== ZIP_LOCAL) bad(label);
    const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    const raw = buf.subarray(start, start + size);
    const xml =
      method === 0
        ? raw.toString("utf8")
        : method === 8
          ? inflateRawSync(raw, { maxOutputLength: 1_000_000 }).toString("utf8")
          : bad(label);
    if (!xml.includes("wordprocessingml.document.main+xml")) bad(label);
    if (/macroEnabled|vbaProject/i.test(xml)) bad(label, "documents with macros are not accepted.");
  } catch (error) {
    if (error instanceof JoinInputError) throw error;
    bad(label);
  }
};

interface CheckedDocument {
  buffer: Buffer;
  extension: Extension;
  mime: string;
  size: number;
  displayName: string;
}

/** Everything the server checks about one uploaded document before anything is stored. */
const checkDocument = async (value: FormDataEntryValue | null, label: string): Promise<CheckedDocument> => {
  if (!(value instanceof File) || value.size === 0) throw new JoinInputError(`${label}: please choose a file.`);
  if (value.size > MAX_DOCUMENT_BYTES) throw new JoinInputError(`${label}: the file is too large (maximum 2 MB).`);
  const extension = value.name.toLowerCase().split(".").pop() as string;
  if (extension !== "pdf" && extension !== "docx")
    throw new JoinInputError(`${label}: only PDF or Word (.docx) files are allowed.`);
  const mime = DOCUMENT_TYPES[extension];
  if (value.type !== mime) throw new JoinInputError(`${label}: only PDF or Word (.docx) files are allowed.`);
  const buffer = Buffer.from(await value.arrayBuffer());
  if (extension === "pdf") inspectPdf(buffer, label);
  else inspectDocx(buffer, label);
  // The original name is only kept for the admin to read; it is never used in a storage path.
  const displayName =
    value.name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "").replace(/\s+/g, " ").trim().slice(0, 100) ||
    `document.${extension}`;
  return { buffer, extension, mime, size: buffer.length, displayName };
};

// ---------------------------------------------------------------- application fields

const clean = (value: FormDataEntryValue | null, label: string, max: number, required = true) => {
  const text = String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (required && !text) throw new JoinInputError(`${label} is required.`);
  if (text.length > max) throw new JoinInputError(`${label} is too long (maximum ${max} characters).`);
  return text;
};

const readFields = (form: FormData, accountEmail: string) => {
  const email = clean(form.get("email") || accountEmail, "Email", 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new JoinInputError("Please enter a valid email address.");
  const allowedFields = FIELDS.map((field) => field.id);
  const fields = [...new Set(form.getAll("fields").map(String))].filter((id) => allowedFields.includes(id));
  if (fields.length === 0) throw new JoinInputError("Choose at least one field you would like to teach in.");
  return {
    fullName: clean(form.get("fullName"), "Full name", 100),
    email,
    phone: clean(form.get("phone"), "Phone or WhatsApp number", 30),
    location: clean(form.get("location"), "Country and city", 120),
    fields,
    subjects: clean(form.get("subjects"), "Subjects you would teach", 300),
    qualifications: clean(form.get("qualifications"), "Qualifications and experience", 2000),
    motivation: clean(form.get("motivation"), "Why you want to teach with ShininChrist", 2000),
  };
};

// ---------------------------------------------------------------- reading an applicant's own status

export const STATUS_TEXT: Record<string, string> = {
  submitted: "Received",
  under_review: "Being reviewed",
  accepted: "Approved",
  declined: "Not approved this time",
  scheduled: "Being reviewed",
  completed: "Completed",
};

/**
 * The signed-in person's own latest application, in safe terms only: no storage paths or links, and not the admins'
 * internal notes. decisionMessage is a message an admin wrote for the applicant (stored in the application's data).
 */
export const getOwnTeacherApplication = async (userId: string, roles: readonly string[]) => {
  const latest = await prisma.form_submissions.findFirst({
    where: { type: "teacher_application", user_id: userId },
    orderBy: { created_at: "desc" },
  });
  const isTeacher = roles.includes("teacher");
  const open = latest ? (OPEN_STATUSES as readonly string[]).includes(latest.status) : false;
  const data = (latest?.data ?? {}) as Record<string, unknown>;
  const documents = (data.documents ?? {}) as Record<string, unknown>;
  return {
    isTeacher,
    canApply: !isTeacher && !open,
    application: latest
      ? {
          reference: latest.reference,
          status: latest.status,
          statusText: STATUS_TEXT[latest.status] ?? latest.status,
          submittedAt: latest.created_at.toISOString(),
          hasCv: Boolean(documents.cv),
          hasCoverLetter: Boolean(documents.coverLetter),
          decisionMessage: typeof data.decisionMessage === "string" ? data.decisionMessage : null,
        }
      : null,
  };
};

// ---------------------------------------------------------------- submitting

const removeFiles = async (paths: string[]) => {
  if (paths.length === 0) return;
  try {
    // The applicant's own session has no delete right (by design), so the server's admin client cleans up.
    const { error } = await createAdminClient().storage.from(BUCKET).remove(paths);
    if (error) console.error("[teacher-application] cleanup failed:", error.message);
  } catch (error) {
    console.error("[teacher-application] cleanup failed:", error);
  }
};

const assertCanApply = async (db: Prisma.TransactionClient | typeof prisma, userId: string, roles: readonly string[]) => {
  if (roles.includes("teacher"))
    throw new TeacherApplicationError(409, "You are already a ShininChrist teacher.");
  const open = await db.form_submissions.findFirst({
    where: { type: "teacher_application", user_id: userId, status: { in: [...OPEN_STATUSES] } },
    select: { id: true },
  });
  if (open)
    throw new TeacherApplicationError(409, "You already have a teacher application in progress. We will be in touch.");
};

export const submitTeacherApplication = async (
  user: { id: string; email: string; name: string; roles: readonly string[] },
  form: FormData,
) => {
  await assertCanApply(prisma, user.id, user.roles);

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.form_submissions.count({
    where: { type: "teacher_application", user_id: user.id, created_at: { gte: since } },
  });
  if (recent >= MAX_APPLICATIONS_PER_DAY)
    throw new TeacherApplicationError(429, "You have sent too many applications today. Please try again tomorrow.");

  // Check everything before anything is stored.
  const fields = readFields(form, user.email);
  const cv = await checkDocument(form.get("cv"), "CV");
  const coverLetter = await checkDocument(form.get("coverLetter"), "Cover letter");

  const applicationId = crypto.randomUUID();
  const folder = `teacher-applications/${user.id}/${applicationId}`;
  const cvPath = `${folder}/cv-${crypto.randomUUID()}.${cv.extension}`;
  const coverPath = `${folder}/cover-letter-${crypto.randomUUID()}.${coverLetter.extension}`;

  // Uploaded with the applicant's own session, so the storage rules (their own folder, PDF/DOCX, 5 MB) apply as well.
  const supabase = await createClient();
  const uploaded: string[] = [];
  try {
    for (const [path, doc] of [
      [cvPath, cv],
      [coverPath, coverLetter],
    ] as const) {
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, new Blob([new Uint8Array(doc.buffer)], { type: doc.mime }), { contentType: doc.mime, upsert: false });
      if (error) {
        console.error("[teacher-application] upload failed:", error.message);
        throw new TeacherApplicationError(502, "We could not store your documents. Please try again.");
      }
      uploaded.push(path);
    }

    const submission = await prisma.$transaction(async (tx) => {
      // One application at a time per person, even if two requests arrive together.
      // $executeRaw: the lock function returns `void`, which the database driver cannot read back.
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${"teacher_application:" + user.id}))`;
      await assertCanApply(tx, user.id, user.roles);
      const row = await tx.form_submissions.create({
        data: {
          id: applicationId,
          type: "teacher_application",
          status: "submitted",
          user_id: user.id,
          name: fields.fullName,
          email: fields.email,
          file_paths: [cvPath, coverPath],
          data: {
            ...fields,
            documents: {
              cv: { path: cvPath, fileName: cv.displayName, size: cv.size, type: cv.mime },
              coverLetter: { path: coverPath, fileName: coverLetter.displayName, size: coverLetter.size, type: coverLetter.mime },
            },
          },
        },
      });
      await tx.audit_log.create({
        data: {
          actor_id: user.id,
          action: "academy.teacher_application_submitted",
          target: `form_submissions:${row.id}`,
          details: { reference: row.reference, fields: fields.fields },
        },
      });
      return row;
    });

    try {
      await alertAdmins(
        `teacher_application:${submission.id}`,
        "New teacher application",
        `${fields.fullName} applied to teach.`,
        [
          { label: "Reference", value: submission.reference },
          { label: "Email", value: fields.email },
          { label: "Phone", value: fields.phone },
          { label: "Location", value: fields.location },
          { label: "Subjects", value: fields.subjects },
        ],
        "/admin/academy/teacher-applications",
        "Review applications",
      );
    } catch (error) {
      console.error("[teacher-application] admin email failed:", error);
    }
    return { reference: submission.reference };
  } catch (error) {
    await removeFiles(uploaded); // no file is left behind when the application did not save
    throw error;
  }
};
