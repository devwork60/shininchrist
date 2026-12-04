"use client";

import { useMemo, useState } from "react";
import type { AdminEnrollmentView } from "@/lib/academy-enrollments-admin";

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "active", label: "Active" },
  { id: "rejected", label: "Rejected" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "all", label: "All" },
];

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  active: "bg-emerald-100 text-emerald-800 border-emerald-300",
  rejected: "bg-stone-100 text-stone-700 border-stone-300",
  withdrawn: "bg-stone-100 text-stone-600 border-stone-300",
};

const input =
  "w-full rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Admin: approve or reject course enrolment requests, and remove an active learner, with a note the member reads. */
const EnrollmentsReview = ({ initial }: { initial: AdminEnrollmentView[] }) => {
  const [rows, setRows] = useState(initial);
  const [tab, setTab] = useState("pending");
  const [courseId, setCourseId] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const courses = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) seen.set(r.course.id, r.course.title);
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const scoped = rows.filter((r) => courseId === "all" || r.course.id === courseId);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: scoped.length, pending: 0, active: 0, rejected: 0, withdrawn: 0 };
    for (const r of scoped) c[r.status] += 1;
    return c;
  }, [scoped]);
  const visible = scoped.filter((r) => tab === "all" || r.status === tab);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  const open = (row: AdminEnrollmentView) => {
    setSelectedId(row.id);
    setNote(row.decisionNote ?? "");
    setFeedback(null);
  };

  const act = async (action: "approve" | "reject") => {
    if (!selected) return;
    if (action === "reject" && !note.trim()) {
      setFeedback({ ok: false, text: "Please write a note explaining why. The member will read it." });
      return;
    }
    const who = selected.member.name || selected.member.email;
    const sure =
      action === "approve"
        ? `Approve ${who} for "${selected.course.title}"?`
        : selected.status === "active"
          ? `Remove ${who} from "${selected.course.title}"? Their history is kept, and they are emailed.`
          : `Reject ${who}'s request for "${selected.course.title}"? They are emailed.`;
    if (!window.confirm(sure)) return;
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`/api/admin/academy/enrollments/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.enrollments) setRows(data.enrollments as AdminEnrollmentView[]);
    setFeedback(
      res.ok
        ? { ok: true, text: action === "approve" ? "Approved. The member is enrolled and has been emailed." : "Done. The member has been emailed." }
        : { ok: false, text: data.error ?? "Could not save the decision." },
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <section aria-label="Enrollments">
        <label className="grid gap-1 text-xs font-semibold text-text-grey">
          Course
          <select className={input} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="all">All courses</option>
            {courses.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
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
            <li className="rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">Nothing here.</li>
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
                  <span className="font-semibold text-card-heading">{row.member.name || row.member.email || "Member"}</span>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[row.status]}`}>
                    {row.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-text-grey">
                  {row.course.title} · {when(row.requestedAt)}
                  {row.requestCount > 1 ? ` · Re-request #${row.requestCount}` : ""}
                  {row.status === "active" ? ` · ${row.progress.completed}/${row.progress.total} lessons` : ""}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Enrollment details">
        {!selected ? (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-6 text-sm text-text-grey">
            Choose a request to review it.
          </div>
        ) : (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-2xl font-semibold text-primary-green">{selected.course.title}</h2>
                <p className="text-xs text-text-grey">
                  Course is {selected.course.status.replace("_", " ")}
                  {selected.course.status !== "published" ? " (not open for new approvals)" : ""}
                </p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${STATUS_COLORS[selected.status]}`}>
                {selected.status}
              </span>
            </div>

            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Member</dt>
                <dd className="text-text-dark">{selected.member.name || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Email</dt>
                <dd className="break-all text-text-dark">{selected.member.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Member ID</dt>
                <dd className="text-text-dark">{selected.member.memberId ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Membership</dt>
                <dd className={selected.member.membershipStatus === "active" ? "text-text-dark" : "font-semibold text-red-800"}>
                  {selected.member.membershipStatus ?? "none"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Requested</dt>
                <dd className="text-text-dark">
                  {when(selected.requestedAt)} (request #{selected.requestCount})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Lesson progress</dt>
                <dd className="text-text-dark">
                  {selected.progress.completed} / {selected.progress.total} lessons (
                  {selected.progress.total === 0 ? 0 : Math.round((selected.progress.completed / selected.progress.total) * 100)}%)
                  {selected.status !== "active" && selected.progress.completed > 0 ? " · kept from earlier" : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-grey">Last decision</dt>
                <dd className="text-text-dark">
                  {selected.decidedAt ? `${when(selected.decidedAt)}${selected.decidedBy ? ` by ${selected.decidedBy}` : ""}` : "—"}
                </dd>
              </div>
            </dl>
            {selected.requestCount > 1 && (
              <p className="mt-3 text-xs text-text-grey">
                This member has asked {selected.requestCount} times. Earlier decisions are in the audit log.
              </p>
            )}

            {selected.status === "pending" || selected.status === "active" ? (
              <div className="mt-5 grid gap-3">
                <label className="grid gap-1 text-sm text-text-dark">
                  Note to the member ({selected.status === "pending" ? "needed to reject, optional to approve" : "needed to remove"})
                  <textarea className={input} rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                {selected.status === "pending" && selected.member.membershipStatus !== "active" && (
                  <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                    This member&apos;s membership is not active, so the request cannot be approved.
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  {selected.status === "pending" && (
                    <button
                      type="button"
                      disabled={busy || selected.course.status !== "published" || selected.member.membershipStatus !== "active"}
                      onClick={() => act("approve")}
                      className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act("reject")}
                    className="rounded-lg border border-red-800/40 px-5 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                  >
                    {selected.status === "active" ? "Remove from course" : "Reject"}
                  </button>
                </div>
              </div>
            ) : (
              selected.decisionNote && (
                <p className="mt-5 rounded-md bg-cream p-3 text-sm text-text-dark">
                  <span className="font-semibold">Note: </span>
                  {selected.decisionNote}
                </p>
              )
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

export default EnrollmentsReview;
