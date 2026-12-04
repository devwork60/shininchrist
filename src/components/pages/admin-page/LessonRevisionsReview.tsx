"use client";

import { useMemo, useState } from "react";
import type { LessonRevisionView, LessonText } from "@/lib/academy-lesson-reviews";

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "all", label: "All" },
];

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  approved: "bg-emerald-100 text-emerald-800 border-emerald-300",
  rejected: "bg-stone-100 text-stone-700 border-stone-300",
  withdrawn: "bg-stone-100 text-stone-600 border-stone-300",
};

const input =
  "w-full rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

const Row = ({ label, value, changed }: { label: string; value: string; changed?: boolean }) => (
  <div className={changed ? "rounded-md bg-amber-50 p-2" : "p-2"}>
    <p className="text-xs font-semibold uppercase tracking-wide text-text-grey">
      {label}
      {changed && <span className="ml-2 normal-case text-amber-800">changed</span>}
    </p>
    <p className="mt-1 whitespace-pre-line break-words text-sm text-text-dark">{value || "—"}</p>
  </div>
);

const Lesson = ({ heading, lesson, against }: { heading: string; lesson: LessonText | null; against?: LessonText | null }) => (
  <div className="min-w-0 rounded-lg border border-primary-green/10 bg-cream p-3">
    <p className="text-sm font-semibold text-card-heading">{heading}</p>
    {lesson ? (
      <div className="mt-2 grid gap-1">
        <Row label="Title" value={lesson.title} changed={against ? against.title !== lesson.title : false} />
        <Row label="Summary" value={lesson.summary} changed={against ? against.summary !== lesson.summary : false} />
        <Row label="Lesson text" value={lesson.content} changed={against ? against.content !== lesson.content : false} />
        <Row label="Video address" value={lesson.videoUrl} changed={against ? against.videoUrl !== lesson.videoUrl : false} />
        <Row label="Position" value={lesson.position === null ? "" : String(lesson.position)} />
      </div>
    ) : (
      <p className="mt-2 text-sm text-text-grey">Nothing is published yet: this is a new lesson.</p>
    )}
  </div>
);

/** Admin: read teachers' lesson submissions next to the published lesson, then approve (publish) or reject with a note. */
const LessonRevisionsReview = ({ initial }: { initial: LessonRevisionView[] }) => {
  const [rows, setRows] = useState(initial);
  const [tab, setTab] = useState("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, pending: 0, approved: 0, rejected: 0, withdrawn: 0 };
    for (const r of rows) c[r.status] += 1;
    return c;
  }, [rows]);
  const visible = rows.filter((r) => tab === "all" || r.status === tab);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  const open = (row: LessonRevisionView) => {
    setSelectedId(row.id);
    setNote(row.reviewNote ?? "");
    setFeedback(null);
  };

  const act = async (action: "approve" | "reject") => {
    if (!selected) return;
    if (action === "reject" && !note.trim()) {
      setFeedback({ ok: false, text: "Please write a note explaining why it was not approved. The teacher will read it." });
      return;
    }
    const sure =
      action === "approve"
        ? `Approve and publish "${selected.proposed.title}"? It becomes visible to members straight away.`
        : `Reject "${selected.proposed.title}"? The teacher will see your note.`;
    if (!window.confirm(sure)) return;
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`/api/admin/academy/lesson-revisions/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.revisions) setRows(data.revisions as LessonRevisionView[]);
    setFeedback(
      res.ok
        ? { ok: true, text: action === "approve" ? "Approved. The lesson is now published." : "Rejected. The teacher can read your note." }
        : { ok: false, text: data.error ?? "Could not save the decision." },
    );
  };

  const cannotApprove = selected
    ? selected.stale
      ? "This lesson was updated after the teacher started this edit. Reject it so they can send an updated version."
      : selected.isOwn
        ? "You submitted this yourself, so another administrator must approve it."
        : !selected.authorEligible
          ? "The author no longer holds the teacher role or is no longer assigned to this course. Assign them again first, or reject this submission."
          : null
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <section aria-label="Submissions">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                tab === t.id ? "border-primary-green bg-primary-green text-white-color" : "border-primary-green/25 text-primary-green"
              }`}
            >
              {t.label} ({counts[t.id] ?? 0})
            </button>
          ))}
        </div>
        <ul className="mt-4 grid gap-2">
          {visible.length === 0 && (
            <li className="rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
              Nothing here.
            </li>
          )}
          {visible.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => open(row)}
                aria-current={row.id === selectedId}
                className={`w-full rounded-xl border bg-white-color p-4 text-left ${
                  row.id === selectedId ? "border-primary-green" : "border-primary-green/10 hover:border-primary-green/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-card-heading">{row.proposed.title}</span>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[row.status]}`}>
                    {row.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-text-grey">
                  {row.course.title} · {row.teacher.name || row.teacher.email || "Teacher"} · {when(row.createdAt)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className="rounded-full bg-primary-green/10 px-2 py-0.5 text-xs font-semibold text-primary-green">
                    {row.kind === "new" ? "New lesson proposal" : "Lesson edit"}
                  </span>
                  {row.stale && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Stale</span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Submission details">
        {!selected ? (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-6 text-sm text-text-grey">
            Choose a submission to compare it with the published lesson.
          </div>
        ) : (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-2xl font-semibold text-primary-green">{selected.proposed.title}</h2>
                <p className="text-xs text-text-grey">
                  {selected.course.title} · by {selected.teacher.name || selected.teacher.email || "a teacher"} · sent{" "}
                  {when(selected.createdAt)}
                  {selected.reviewedAt ? ` · decided ${when(selected.reviewedAt)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <span className="rounded-full bg-primary-green/10 px-2 py-0.5 text-xs font-semibold text-primary-green">
                  {selected.kind === "new" ? "New lesson proposal" : "Lesson edit"}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[selected.status]}`}>
                  {selected.status}
                </span>
                {selected.stale && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Stale</span>}
              </div>
            </div>

            {selected.kind === "edit" && selected.current && (
              <p className="mt-3 text-xs text-text-grey">
                Based on version {selected.baseContentVersion}; the published lesson is on version {selected.current.contentVersion}.
              </p>
            )}

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Lesson heading="Published now" lesson={selected.current} />
              <Lesson heading="Proposed" lesson={selected.proposed} against={selected.current} />
            </div>

            {selected.status === "pending" ? (
              <div className="mt-5 grid gap-3">
                <label className="grid gap-1 text-sm text-text-dark">
                  Note to the teacher (needed to reject, optional to approve)
                  <textarea className={input} rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                {cannotApprove && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{cannotApprove}</p>}
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy || cannotApprove !== null}
                    onClick={() => act("approve")}
                    className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-50"
                  >
                    Approve &amp; publish
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act("reject")}
                    className="rounded-lg border border-red-800/40 px-5 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ) : (
              selected.reviewNote && (
                <p className="mt-5 rounded-md bg-cream p-3 text-sm text-text-dark">
                  <span className="font-semibold">Note: </span>
                  {selected.reviewNote}
                </p>
              )
            )}
            {selected.publishedLessonId && selected.status === "approved" && (
              <p className="mt-3 text-xs text-text-grey">Published as lesson {selected.publishedLessonId}.</p>
            )}
            {feedback && (
              <p role="status" className={`mt-3 text-sm ${feedback.ok ? "text-primary-green" : "text-red-800"}`}>
                {feedback.text}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default LessonRevisionsReview;
