"use client";

import { useRef, useState } from "react";
import type { TeacherCourse, TeacherLesson } from "@/lib/academy-teacher-dashboard";
import { whenTime } from "./learnerFormat";
import { REVISION_LABEL, STATUS_TEXT, fieldTitle } from "./TeacherDashboard";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

const input =
  "w-full rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

type Editor =
  | { mode: "new" }
  | { mode: "edit"; lessonId: string; lessonTitle: string; baseContentVersion: number };

/** One assigned course: overview, lessons, and the teacher's own submissions. Lessons are sent for review, never published here. */
const TeacherCourseView = ({ course: initial }: { course: TeacherCourse }) => {
  const [course, setCourse] = useState(initial);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [form, setForm] = useState({ title: "", summary: "", content: "", videoUrl: "" });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const published = course.status === "published";
  const base = `/api/academy/teacher/courses/${course.id}/revisions`;

  const openNew = () => {
    setEditor({ mode: "new" });
    setForm({ title: "", summary: "", content: "", videoUrl: "" });
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };
  const openEdit = (lesson: TeacherLesson) => {
    setEditor({ mode: "edit", lessonId: lesson.id, lessonTitle: lesson.title, baseContentVersion: lesson.contentVersion });
    setForm({ title: lesson.title, summary: lesson.summary, content: lesson.content, videoUrl: lesson.videoUrl });
    setFeedback(null);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setBusy(true);
    setFeedback(null);
    const res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        ...(editor.mode === "edit" ? { lessonId: editor.lessonId, baseContentVersion: editor.baseContentVersion } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.course) setCourse(data.course as TeacherCourse);
    if (res.ok) {
      setEditor(null);
      setFeedback({ ok: true, text: "Sent. An administrator will review it. The published lesson stays the same until then." });
    } else {
      if (res.status === 409) setEditor(null); // the lesson on screen is now the latest one; open the edit again from it
      setFeedback({ ok: false, text: data.error ?? "Could not send your lesson. Please try again." });
    }
  };

  const withdraw = async (revisionId: string) => {
    if (!window.confirm("Withdraw this submission? An administrator will no longer review it.")) return;
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`${base}/${revisionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "withdraw" }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.course) setCourse(data.course as TeacherCourse);
    setFeedback(
      res.ok
        ? { ok: true, text: "Withdrawn. You can send a new version whenever you are ready." }
        : { ok: false, text: data.error ?? "Could not withdraw it. Please try again." },
    );
  };

  const hasPending = (lessonId: string) => course.revisions.some((r) => r.status === "pending" && r.lessonId === lessonId);

  return (
    <div className="grid gap-8">
      <section className="rounded-xl border border-primary-green/10 bg-white-color p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-card-heading">
            {STATUS_TEXT[course.status] ?? course.status}
          </span>
          <span className="text-xs text-text-grey">
            {[fieldTitle(course.field), course.level, course.duration].filter(Boolean).join(" · ")}
          </span>
        </div>
        {course.summary && <p className="mt-3 text-base font-medium text-text-dark">{course.summary}</p>}
        {course.description && (
          <div className="mt-3 grid gap-3 text-sm text-text-dark">
            {course.description
              .split(/\n{2,}/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((paragraph, i) => (
                <p key={i} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
          </div>
        )}
      </section>

      {feedback && (
        <p
          role="status"
          className={`rounded-md border p-3 text-sm ${feedback.ok ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-800/30 bg-red-50 text-red-900"}`}
        >
          {feedback.text}
        </p>
      )}

      <section aria-label="Lessons">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-semibold text-primary-green">Lessons ({course.lessons.length})</h2>
          <button
            type="button"
            disabled={!published || busy}
            onClick={openNew}
            title={published ? undefined : "Lessons can only be submitted to a published course"}
            className="rounded-lg bg-primary-green px-4 py-2 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-50"
          >
            Submit a new lesson
          </button>
        </div>
        {!published && (
          <p className="mt-2 text-sm text-text-grey">
            This course is not published, so lessons cannot be submitted to it right now.
          </p>
        )}

        {editor && (
          <form
            ref={formRef}
            onSubmit={submit}
            className="mt-4 grid gap-3 rounded-xl border border-primary-gold/40 bg-white-color p-5"
          >
            <h3 className="font-heading text-lg font-semibold text-primary-green">
              {editor.mode === "new" ? "Submit a new lesson" : `Propose an edit to “${editor.lessonTitle}”`}
            </h3>
            <p className="text-xs text-text-grey">
              An administrator reviews this before anyone can see it. Nothing on the website changes until it is approved.
            </p>
            <label className="grid gap-1 text-sm text-text-dark">
              Lesson title
              <input className={input} required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm text-text-dark">
              Short summary (optional)
              <input className={input} maxLength={300} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm text-text-dark">
              Lesson text (leave a blank line between paragraphs)
              <textarea className={input} rows={10} maxLength={20000} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm text-text-dark">
              Video address (optional, starting with https://)
              <input className={input} value={form.videoUrl} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} />
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy} className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60">
                {busy ? "Sending…" : "Send for review"}
              </button>
              <button type="button" disabled={busy} onClick={() => setEditor(null)} className="rounded-lg border border-primary-green/30 px-5 py-2.5 text-sm font-semibold text-primary-green hover:bg-primary-green/5">
                Cancel
              </button>
            </div>
          </form>
        )}

        {course.lessons.length === 0 ? (
          <p className="mt-3 rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
            This course has no lessons yet.
          </p>
        ) : (
          <ol className="mt-3 grid gap-3">
            {course.lessons.map((lesson, index) => (
              <li key={lesson.id} className="rounded-xl border border-primary-green/10 bg-white-color p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-semibold text-card-heading">
                    {index + 1}. {lesson.title}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-grey">Version {lesson.contentVersion}</span>
                    <button
                      type="button"
                      disabled={!published || busy || hasPending(lesson.id)}
                      onClick={() => openEdit(lesson)}
                      title={hasPending(lesson.id) ? "You already have an edit of this lesson waiting for review" : undefined}
                      className="rounded border border-primary-green/25 px-2 py-1 text-xs font-semibold text-primary-green hover:bg-primary-green/5 disabled:opacity-50"
                    >
                      Propose an edit
                    </button>
                  </div>
                </div>
                {lesson.summary && <p className="mt-1 text-sm text-text-grey">{lesson.summary}</p>}
                {lesson.content && (
                  <details className="mt-2 text-sm text-text-dark">
                    <summary className="cursor-pointer font-semibold text-primary-green">Read the lesson</summary>
                    <div className="mt-2 grid gap-2">
                      {lesson.content
                        .split(/\n{2,}/)
                        .map((p) => p.trim())
                        .filter(Boolean)
                        .map((paragraph, i) => (
                          <p key={i} className="whitespace-pre-line">
                            {paragraph}
                          </p>
                        ))}
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="Live classes">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Live classes</h2>
        <p className="mt-1 text-xs text-text-grey">Scheduled by an administrator. Times are shown in UTC.</p>
        {course.liveClasses.length === 0 ? (
          <p className="mt-3 rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
            No live class has been scheduled for this course yet.
          </p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {[...course.liveClasses.filter((c) => c.upcoming), ...course.liveClasses.filter((c) => !c.upcoming).reverse()].map(
              (c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-green/10 bg-white-color p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-card-heading">{c.title}</p>
                    <p className="text-xs text-text-grey">
                      {whenTime(c.startsAt)}
                      {c.provider ? ` · ${c.provider}` : ""} ·{" "}
                      {c.upcoming ? "Upcoming" : c.status === "cancelled" ? "Cancelled" : c.status === "completed" ? "Completed" : "Ended"}
                    </p>
                    {c.description && <p className="mt-1 text-sm text-text-dark">{c.description}</p>}
                  </div>
                  {c.joinUrl ? (
                    <a href={c.joinUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-primary-green px-4 py-2 text-sm font-semibold text-white-color hover:opacity-90">
                      Join class
                    </a>
                  ) : c.recordingUrl ? (
                    <a href={c.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary-green underline">
                      Watch recording
                    </a>
                  ) : null}
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      <section aria-label="Your submissions">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Your lesson submissions</h2>
        {course.revisions.length === 0 ? (
          <p className="mt-3 rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
            You have not sent any lessons for this course yet.
          </p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {course.revisions.map((revision) => {
              const label = REVISION_LABEL[revision.status];
              return (
                <li key={revision.id} className="rounded-xl border border-primary-green/10 bg-white-color p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-card-heading">{revision.title}</p>
                      <p className="text-xs text-text-grey">
                        {revision.lessonId ? `Edit of “${revision.lessonTitle ?? "a lesson"}”` : "New lesson"} · sent{" "}
                        {when(revision.createdAt)}
                        {revision.reviewedAt ? ` · reviewed ${when(revision.reviewedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${label?.tone ?? ""}`}>
                        {label?.text ?? revision.status}
                      </span>
                      {revision.status === "pending" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => withdraw(revision.id)}
                          className="rounded border border-red-800/40 px-2 py-1 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                  {revision.stale && (
                    <p className="mt-2 text-sm text-amber-900">
                      This lesson was changed after you started this edit, so it cannot be approved as it is. Withdraw
                      it and send a new edit based on the latest version.
                    </p>
                  )}
                  {revision.reviewNote && (
                    <p className="mt-2 rounded-md bg-cream p-3 text-sm text-text-dark">
                      <span className="font-semibold">Note from the administrator: </span>
                      {revision.reviewNote}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default TeacherCourseView;
