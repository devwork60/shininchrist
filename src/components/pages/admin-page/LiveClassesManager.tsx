"use client";

import Link from "next/link";
import { useState } from "react";
import type { AdminLiveClass } from "@/lib/academy-live-classes";

type CourseOption = { id: string; title: string; status: string };

const input =
  "w-full min-w-0 rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const TABS = [
  { id: "scheduled", label: "Scheduled" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
];

const STATUS_COLORS: Record<string, string> = {
  scheduled: "bg-blue-100 text-blue-800 border-blue-300",
  completed: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-stone-100 text-stone-700 border-stone-300",
};

const shown = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso)) +
  " UTC";

/** ISO time -> the value a datetime-local box expects, in the admin's own time zone. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** A datetime-local value (the admin's own time zone) -> ISO, or "" when empty. */
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : "");

const EMPTY = { courseId: "", title: "", description: "", provider: "", startsAt: "", endsAt: "", joinUrl: "", recordingUrl: "" };

/** Admin: schedule live classes on an external meeting service, edit them, add recordings, complete or cancel them. */
const LiveClassesManager = ({ initial, courses }: { initial: AdminLiveClass[]; courses: CourseOption[] }) => {
  const [rows, setRows] = useState(initial);
  const [tab, setTab] = useState("scheduled");
  const [courseFilter, setCourseFilter] = useState("all");
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const scoped = rows.filter((r) => courseFilter === "all" || r.course.id === courseFilter);
  const visible = scoped.filter((r) => tab === "all" || r.status === tab);
  const editing = rows.find((r) => r.id === editingId) ?? null;

  const send = async (url: string, method: "POST" | "PATCH", body: unknown, success: string) => {
    setBusy(true);
    setFeedback(null);
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.liveClasses) {
      setRows(data.liveClasses as AdminLiveClass[]);
      setFeedback({ ok: true, text: success });
      return true;
    }
    setFeedback({ ok: false, text: data.error ?? "Could not save. Please try again." });
    return false;
  };

  const startEdit = (row: AdminLiveClass) => {
    setEditingId(row.id);
    setForm({
      courseId: row.course.id,
      title: row.title,
      description: row.description,
      provider: row.provider,
      startsAt: toLocalInput(row.startsAt),
      endsAt: toLocalInput(row.endsAt),
      joinUrl: row.joinUrl,
      recordingUrl: row.recordingUrl,
    });
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const times = { startsAt: fromLocalInput(form.startsAt), endsAt: fromLocalInput(form.endsAt) };
    if (editing) {
      const body =
        editing.status === "completed"
          ? { recordingUrl: form.recordingUrl }
          : {
              title: form.title,
              description: form.description,
              provider: form.provider,
              ...times,
              joinUrl: form.joinUrl,
            };
      if (await send(`/api/admin/academy/live-classes/${editing.id}`, "PATCH", body, "Saved.")) cancelEdit();
    } else {
      const ok = await send(
        "/api/admin/academy/live-classes",
        "POST",
        { courseId: form.courseId, title: form.title, description: form.description, provider: form.provider, ...times, joinUrl: form.joinUrl },
        "Live class scheduled. Enrolled learners and the course's teachers can now see it.",
      );
      if (ok) setForm(EMPTY);
    }
  };

  const setStatus = (row: AdminLiveClass, status: "completed" | "cancelled" | "scheduled") => {
    const word = { completed: "Mark as completed", cancelled: "Cancel", scheduled: "Restore" }[status];
    if (!window.confirm(`${word} "${row.title}"?`)) return;
    void send(`/api/admin/academy/live-classes/${row.id}`, "PATCH", { status }, "Status changed.");
  };

  const completedEdit = editing?.status === "completed";

  return (
    <div className="grid gap-8">
      <form onSubmit={submit} className="grid gap-4 rounded-xl border border-primary-green/10 bg-white-color p-5">
        <h2 className="font-heading text-xl font-semibold text-primary-green">
          {editing ? `Edit "${editing.title}"` : "Schedule a live class"}
        </h2>
        <p className="text-xs text-text-grey">
          Create the meeting on your own Zoom, Google Meet or other service, then paste its https link here. Times are in
          your computer&apos;s time zone.
        </p>
        {completedEdit ? (
          <label className="grid gap-1 text-sm text-text-dark">
            Recording link (https://…, optional)
            <input className={input} value={form.recordingUrl} onChange={(e) => setForm({ ...form, recordingUrl: e.target.value })} />
          </label>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm text-text-dark">
                Course
                <select
                  className={input}
                  required
                  disabled={Boolean(editing)}
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                >
                  <option value="">Choose a course…</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                      {c.status !== "published" ? ` (${c.status.replace("_", " ")})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Title
                <input className={input} required maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Starts
                <input type="datetime-local" className={input} required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Ends
                <input type="datetime-local" className={input} required value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Meeting link (https://…)
                <input className={input} required value={form.joinUrl} placeholder="https://meet.google.com/…" onChange={(e) => setForm({ ...form, joinUrl: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Meeting service (optional, e.g. Zoom)
                <input className={input} maxLength={60} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
              </label>
            </div>
            <label className="grid gap-1 text-sm text-text-dark">
              Description (optional)
              <textarea className={input} rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
          </>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60">
            {busy ? "Saving…" : editing ? "Save changes" : "Schedule class"}
          </button>
          {editing && (
            <button type="button" onClick={cancelEdit} className="rounded-lg border border-primary-green/30 px-5 py-2.5 text-sm font-semibold text-primary-green">
              Stop editing
            </button>
          )}
          {feedback && (
            <span role="status" className={`text-sm ${feedback.ok ? "text-primary-green" : "text-red-800"}`}>
              {feedback.text}
            </span>
          )}
        </div>
      </form>

      <section aria-label="Live classes">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-semibold text-text-grey">
            Course
            <select className={input} value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="all">All courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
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
                {t.label} ({t.id === "all" ? scoped.length : scoped.filter((r) => r.status === t.id).length})
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-4 grid gap-3">
          {visible.length === 0 && (
            <li className="rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">No live classes here.</li>
          )}
          {visible.map((row) => (
            <li key={row.id} className="rounded-xl border border-primary-green/10 bg-white-color p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-card-heading">{row.title}</p>
                  <p className="text-xs text-text-grey">
                    {row.course.title} · {shown(row.startsAt)} to {shown(row.endsAt)}
                    {row.provider ? ` · ${row.provider}` : ""}
                  </p>
                  <p className="mt-1 break-all text-xs text-text-grey">
                    Link: {row.joinUrl}
                    {row.recordingUrl ? ` · Recording: ${row.recordingUrl}` : ""}
                  </p>
                  <p className="text-xs text-text-grey">
                    {row.attendanceCount} attendance marks{row.createdBy ? ` · scheduled by ${row.createdBy}` : ""}
                  </p>
                </div>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[row.status]}`}>
                  {row.status}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => startEdit(row)} className="rounded border border-primary-green/30 px-3 py-1 text-xs font-semibold text-primary-green disabled:opacity-50">
                  {row.status === "completed" ? "Add recording link" : "Edit"}
                </button>
                {row.status !== "cancelled" && (
                  <Link
                    href={`/admin/academy/live-classes/${row.id}/attendance`}
                    className="rounded border border-primary-green/30 px-3 py-1 text-xs font-semibold text-primary-green"
                  >
                    Mark attendance
                  </Link>
                )}
                {row.status === "scheduled" && (
                  <>
                    <button type="button" disabled={busy} onClick={() => setStatus(row, "completed")} className="rounded border border-primary-green/30 px-3 py-1 text-xs font-semibold text-primary-green disabled:opacity-50">
                      Mark completed
                    </button>
                    <button type="button" disabled={busy} onClick={() => setStatus(row, "cancelled")} className="rounded border border-red-800/40 px-3 py-1 text-xs font-semibold text-red-800 disabled:opacity-50">
                      Cancel class
                    </button>
                  </>
                )}
                {row.status === "cancelled" && (
                  <button type="button" disabled={busy} onClick={() => setStatus(row, "scheduled")} className="rounded border border-primary-green/30 px-3 py-1 text-xs font-semibold text-primary-green disabled:opacity-50">
                    Restore
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export default LiveClassesManager;
