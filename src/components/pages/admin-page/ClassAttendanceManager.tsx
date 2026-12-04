"use client";

import { useState } from "react";
import type { AttendanceStatus, ClassAttendance } from "@/lib/academy-attendance";

const STATUSES: { value: AttendanceStatus; label: string }[] = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

const input =
  "w-full min-w-0 rounded-md border border-primary-green/25 bg-white-color px-2 py-1.5 text-sm text-text-dark outline-none focus:border-primary-green";

const shown = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso)) +
  " UTC";

type Draft = Record<string, { status: AttendanceStatus | ""; note: string }>;

const draftFrom = (data: ClassAttendance): Draft =>
  Object.fromEntries(
    data.roster.map((r) => [r.enrollmentId, { status: r.attendance?.status ?? "", note: r.attendance?.note ?? "" }]),
  );

/** Admin: mark each enrolled learner's attendance for one live class and save it in one go. */
const ClassAttendanceManager = ({ initial }: { initial: ClassAttendance }) => {
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(initial));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const cancelled = data.liveClass.status === "cancelled";
  const markable = data.roster.filter((r) => r.markable);
  const history = data.roster.filter((r) => !r.markable);

  const set = (id: string, change: Partial<Draft[string]>) =>
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }));
  const markAll = (status: AttendanceStatus) =>
    setDraft((prev) => {
      const next = { ...prev };
      for (const r of markable) next[r.enrollmentId] = { ...next[r.enrollmentId], status };
      return next;
    });

  const save = async () => {
    const entries = markable
      .filter((r) => draft[r.enrollmentId]?.status)
      .map((r) => ({ enrollmentId: r.enrollmentId, status: draft[r.enrollmentId].status, note: draft[r.enrollmentId].note }));
    if (entries.length === 0) {
      setFeedback({ ok: false, text: "Choose a status for at least one learner." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`/api/admin/academy/live-classes/${data.liveClass.id}/attendance`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && json.roster) {
      const next = { liveClass: json.liveClass, roster: json.roster } as ClassAttendance;
      setData(next);
      setDraft(draftFrom(next));
      setFeedback({ ok: true, text: `Saved attendance for ${json.updatedCount} learner(s).` });
    } else {
      setFeedback({ ok: false, text: json.error ?? "Could not save attendance." });
    }
  };

  return (
    <div className="grid gap-6">
      <div className="rounded-xl border border-primary-green/10 bg-white-color p-5">
        <p className="font-semibold text-card-heading">{data.liveClass.title}</p>
        <p className="text-sm text-text-grey">
          {data.liveClass.course.title} · {shown(data.liveClass.startsAt)} · {data.liveClass.status}
        </p>
      </div>

      {cancelled ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This class was cancelled, so attendance cannot be recorded.
        </p>
      ) : markable.length === 0 ? (
        <p className="rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
          No learner is actively enrolled in this course yet. Approve enrollments first.
        </p>
      ) : (
        <section aria-label="Learners" className="rounded-xl border border-primary-green/10 bg-white-color p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-card-heading">Quick fill:</span>
            {STATUSES.map((s) => (
              <button key={s.value} type="button" onClick={() => markAll(s.value)} className="rounded border border-primary-green/25 px-2 py-1 text-xs font-semibold text-primary-green">
                Mark all {s.label.toLowerCase()}
              </button>
            ))}
          </div>
          <ul className="mt-4 divide-y divide-primary-green/10">
            {markable.map((r) => (
              <li key={r.enrollmentId} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,14rem)] md:items-center">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-text-dark">{r.learnerName || r.learnerEmail}</p>
                  <p className="text-xs text-text-grey">
                    {[r.learnerEmail, r.memberId].filter(Boolean).join(" · ")}
                    {r.attendance ? ` · last saved ${shown(r.attendance.markedAt)}` : " · not marked yet"}
                  </p>
                </div>
                <fieldset className="flex flex-wrap gap-2">
                  <legend className="sr-only">Attendance for {r.learnerName || r.learnerEmail}</legend>
                  {STATUSES.map((s) => (
                    <label key={s.value} className="flex items-center gap-1 text-xs text-text-dark">
                      <input
                        type="radio"
                        name={`att-${r.enrollmentId}`}
                        checked={draft[r.enrollmentId]?.status === s.value}
                        onChange={() => set(r.enrollmentId, { status: s.value })}
                      />
                      {s.label}
                    </label>
                  ))}
                </fieldset>
                <input
                  className={input}
                  maxLength={500}
                  placeholder="Note (optional)"
                  aria-label={`Note for ${r.learnerName || r.learnerEmail}`}
                  value={draft[r.enrollmentId]?.note ?? ""}
                  onChange={(e) => set(r.enrollmentId, { note: e.target.value })}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60">
              {busy ? "Saving…" : "Save attendance"}
            </button>
            <span className="text-xs text-text-grey">Learners left without a status are not saved.</span>
          </div>
        </section>
      )}

      {feedback && (
        <p role="status" className={`text-sm ${feedback.ok ? "text-primary-green" : "text-red-800"}`}>
          {feedback.text}
        </p>
      )}

      {history.length > 0 && (
        <section aria-label="Earlier marks" className="rounded-xl border border-primary-green/10 bg-white-color p-5">
          <h2 className="font-semibold text-card-heading">Earlier marks (no longer actively enrolled)</h2>
          <p className="text-xs text-text-grey">Kept as history. They cannot be changed while the learner is not enrolled.</p>
          <ul className="mt-3 grid gap-2 text-sm">
            {history.map((r) => (
              <li key={r.enrollmentId} className="flex flex-wrap justify-between gap-2 rounded-md bg-cream px-3 py-2">
                <span>
                  {r.learnerName || r.learnerEmail} · enrollment {r.enrollmentStatus}
                  {r.membershipStatus !== "active" ? ` · membership ${r.membershipStatus ?? "none"}` : ""}
                </span>
                <span className="font-semibold capitalize text-card-heading">{r.attendance?.status ?? "—"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default ClassAttendanceManager;
