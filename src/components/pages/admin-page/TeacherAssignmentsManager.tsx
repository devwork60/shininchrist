"use client";

import { useState } from "react";
import type { AssignmentRow, CourseOption, TeacherOption } from "@/lib/academy-teacher-assignments";

interface Data {
  assignments: AssignmentRow[];
  teachers: TeacherOption[];
  courses: CourseOption[];
}

const select =
  "w-full min-w-0 rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Admin: give approved teachers their published courses, see who teaches what, and take an assignment away. */
const TeacherAssignmentsManager = ({ initial }: { initial: Data }) => {
  const [data, setData] = useState(initial);
  const [courseId, setCourseId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const published = data.courses.filter((c) => c.eligible);
  const notReady = data.courses.filter((c) => !c.eligible);

  const send = async (method: "POST" | "DELETE", body: { courseId: string; teacherId: string }, success: string) => {
    setBusy(true);
    setFeedback(null);
    const res = await fetch("/api/admin/academy/teacher-assignments", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setData({ assignments: json.assignments, teachers: json.teachers, courses: json.courses });
      setFeedback({ ok: true, text: success });
      return true;
    }
    setFeedback({ ok: false, text: json.error ?? "Something went wrong. Please try again." });
    return false;
  };

  const assign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId || !teacherId) {
      setFeedback({ ok: false, text: "Choose a course and a teacher." });
      return;
    }
    if (await send("POST", { courseId, teacherId }, "Teacher assigned.")) setTeacherId("");
  };

  const remove = (row: AssignmentRow) => {
    if (
      !window.confirm(
        `Remove ${row.teacherName || row.teacherEmail} from "${row.courseTitle}"? They will no longer see this course as a teacher.`,
      )
    )
      return;
    void send("DELETE", { courseId: row.courseId, teacherId: row.teacherId }, "Assignment removed.");
  };

  const byCourse = new Map<string, AssignmentRow[]>();
  for (const row of data.assignments) byCourse.set(row.courseId, [...(byCourse.get(row.courseId) ?? []), row]);

  return (
    <div className="grid gap-8">
      <form onSubmit={assign} className="grid gap-4 rounded-xl border border-primary-green/10 bg-white-color p-5">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Assign a teacher to a course</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm text-text-dark">
            Course (published courses only)
            <select className={select} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">Choose a course…</option>
              {published.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm text-text-dark">
            Approved teacher
            <select className={select} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">Choose a teacher…</option>
              {data.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {(t.name || t.email) + (t.memberId ? ` (${t.memberId})` : "")}
                </option>
              ))}
            </select>
          </label>
        </div>
        {published.length === 0 && (
          <p className="text-sm text-text-grey">No course is published yet. Publish a course in the course editor first.</p>
        )}
        {data.teachers.length === 0 && (
          <p className="text-sm text-text-grey">
            No approved teachers yet. Approve a teacher application first.
          </p>
        )}
        {notReady.length > 0 && (
          <p className="text-xs text-text-grey">
            Not available until published: {notReady.map((c) => `${c.title} (${c.status.replace("_", " ")})`).join(", ")}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Assign teacher"}
          </button>
          {feedback && (
            <span role="status" className={`text-sm ${feedback.ok ? "text-primary-green" : "text-red-800"}`}>
              {feedback.text}
            </span>
          )}
        </div>
      </form>

      <section aria-label="Current assignments">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Current assignments</h2>
        {byCourse.size === 0 ? (
          <p className="mt-3 rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
            No teacher is assigned to any course yet.
          </p>
        ) : (
          <div className="mt-3 grid gap-4">
            {[...byCourse.entries()].map(([id, rows]) => (
              <div key={id} className="rounded-xl border border-primary-green/10 bg-white-color">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary-green/10 px-4 py-3">
                  <span className="font-semibold text-card-heading">{rows[0].courseTitle}</span>
                  {rows[0].courseStatus !== "published" && (
                    <span className="rounded-full bg-primary-gold/20 px-2 py-0.5 text-xs font-semibold text-card-heading">
                      {rows[0].courseStatus.replace("_", " ")} (no longer published)
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-primary-green/10">
                  {rows.map((row) => (
                    <li key={row.teacherId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 text-sm">
                        <p className="font-semibold text-text-dark">{row.teacherName || row.teacherEmail}</p>
                        <p className="text-xs text-text-grey">
                          {[row.teacherEmail, row.memberId].filter(Boolean).join(" · ")} · assigned {when(row.assignedAt)}
                          {row.assignedByName ? ` by ${row.assignedByName}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(row)}
                        className="rounded-lg border border-red-800/40 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default TeacherAssignmentsManager;
