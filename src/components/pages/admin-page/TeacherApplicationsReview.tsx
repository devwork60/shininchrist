"use client";

import { useMemo, useState } from "react";
import { FIELDS } from "@/constant/academyData";
import type { TeacherApplicationView } from "@/lib/teacher-applications-admin";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "submitted", label: "Submitted" },
  { id: "under_review", label: "Under review" },
  { id: "accepted", label: "Accepted" },
  { id: "declined", label: "Declined" },
];

const STATUS_COLORS: Record<string, string> = {
  submitted: "bg-amber-100 text-amber-800 border-amber-300",
  under_review: "bg-blue-100 text-blue-800 border-blue-300",
  accepted: "bg-emerald-100 text-emerald-800 border-emerald-300",
  declined: "bg-stone-100 text-stone-700 border-stone-300",
};

const input =
  "w-full rounded-md border border-primary-green/25 bg-white-color px-3 py-2 text-sm text-text-dark outline-none focus:border-primary-green";

const fieldTitle = (id: string) => FIELDS.find((f) => f.id === id)?.title ?? id;
const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const kb = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const Detail = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <p className="text-xs font-semibold uppercase tracking-wide text-text-grey">{label}</p>
    <div className="mt-1 whitespace-pre-line text-sm text-text-dark">{children || "—"}</div>
  </div>
);

/** Admin review of teacher applications: list, details, private documents, and the Approve / Decline decision. */
const TeacherApplicationsReview = ({ initial }: { initial: TeacherApplicationView[] }) => {
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const visible = useMemo(() => rows.filter((r) => filter === "all" || r.status === filter), [rows, filter]);
  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const decided = selected ? selected.status === "accepted" || selected.status === "declined" : false;

  const open = (row: TeacherApplicationView) => {
    setSelectedId(row.id);
    setNotes(row.adminNotes ?? "");
    setMessage(row.decisionMessage ?? "");
    setFeedback(null);
  };

  const decide = async (decision: "under_review" | "accepted" | "declined") => {
    if (!selected) return;
    const confirmText =
      decision === "accepted"
        ? `Approve ${selected.fullName}? They will become a ShininChrist teacher and be emailed.`
        : decision === "declined"
          ? `Decline ${selected.fullName}'s application? They will be emailed. This cannot be undone.`
          : "Mark this application as under review?";
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`/api/admin/academy/teacher-applications/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, adminNotes: notes, decisionMessage: message }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.application) {
      setRows((prev) => prev.map((r) => (r.id === selected.id ? (data.application as TeacherApplicationView) : r)));
      setFeedback({
        ok: true,
        text:
          decision === "accepted"
            ? "Approved. The teacher role has been granted and the applicant emailed."
            : decision === "declined"
              ? "Declined. The applicant has been emailed."
              : "Marked as under review.",
      });
    } else {
      setFeedback({ ok: false, text: data.error ?? "Could not save the decision." });
    }
  };

  const docLink = (kind: "cv" | "cover-letter") =>
    `/api/admin/academy/teacher-applications/${selected?.id}/document?kind=${kind}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <section aria-label="Applications">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                filter === f.id
                  ? "border-primary-green bg-primary-green text-white-color"
                  : "border-primary-green/25 text-primary-green"
              }`}
            >
              {f.label}
              {f.id !== "all" && (
                <span className="ml-1 opacity-70">({rows.filter((r) => r.status === f.id).length})</span>
              )}
            </button>
          ))}
        </div>
        <ul className="mt-4 grid gap-2">
          {visible.length === 0 && (
            <li className="rounded-xl border border-primary-green/10 bg-white-color p-4 text-sm text-text-grey">
              No applications here yet.
            </li>
          )}
          {visible.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => open(row)}
                aria-current={row.id === selectedId}
                className={`w-full rounded-xl border bg-white-color p-4 text-left ${
                  row.id === selectedId
                    ? "border-primary-green"
                    : "border-primary-green/10 hover:border-primary-green/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-card-heading">
                    {row.fullName || row.accountName || "Applicant"}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_COLORS[row.status] ?? ""}`}
                  >
                    {row.statusText}
                  </span>
                </div>
                <p className="mt-1 text-xs text-text-grey">
                  {row.reference} · {when(row.submittedAt)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Application details">
        {!selected ? (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-6 text-sm text-text-grey">
            Choose an application to read it and open the CV and cover letter.
          </div>
        ) : (
          <div className="rounded-xl border border-primary-green/10 bg-white-color p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-2xl font-semibold text-primary-green">{selected.fullName}</h2>
                <p className="text-xs text-text-grey">
                  {selected.reference} · sent {when(selected.submittedAt)}
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_COLORS[selected.status] ?? ""}`}
              >
                {selected.statusText}
              </span>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Detail label="Email">{selected.email}</Detail>
              <Detail label="Phone or WhatsApp">{selected.phone}</Detail>
              <Detail label="Location">{selected.location}</Detail>
              <Detail label="Account">
                {[selected.accountName, selected.accountEmail].filter(Boolean).join(" · ")}
                {selected.isTeacher ? " (already a teacher)" : ""}
              </Detail>
              <Detail label="Fields of learning">{selected.fields.map(fieldTitle).join(", ")}</Detail>
              <Detail label="Subjects">{selected.subjects}</Detail>
            </div>
            <div className="mt-4 grid gap-4">
              <Detail label="Qualifications and experience">{selected.qualifications}</Detail>
              <Detail label="Why they want to teach">{selected.motivation}</Detail>
            </div>

            <div className="mt-5 rounded-lg border border-primary-green/10 bg-cream p-4">
              <p className="text-sm font-semibold text-card-heading">
                Documents (private, each link works for about 90 seconds)
              </p>
              <ul className="mt-2 grid gap-2 text-sm">
                {(
                  [
                    ["cv", "CV", selected.cv],
                    ["cover-letter", "Cover letter", selected.coverLetter],
                  ] as const
                ).map(([kind, label, doc]) => (
                  <li key={kind} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {label}: {doc ? `${doc.fileName} (${kb(doc.size)})` : "not attached"}
                    </span>
                    {doc && (
                      <a
                        href={docLink(kind)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-primary-green px-3 py-1.5 text-xs font-semibold text-white-color hover:opacity-90"
                      >
                        Open {label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-text-grey">
                Files are not virus-scanned. Open them in a protected viewer, and be careful with anything unexpected.
              </p>
            </div>

            <div className="mt-5 grid gap-3">
              <label className="grid gap-1 text-sm text-text-dark">
                Internal notes (only admins see these)
                <textarea
                  className={input}
                  rows={3}
                  maxLength={2000}
                  value={notes}
                  disabled={decided}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm text-text-dark">
                Message to the applicant (they can read this, and it is included in the email)
                <textarea
                  className={input}
                  rows={3}
                  maxLength={1000}
                  value={message}
                  disabled={decided}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
            </div>

            {decided ? (
              <p className="mt-4 text-sm text-text-grey">
                This application has been {selected.status === "accepted" ? "approved" : "declined"}
                {selected.reviewedAt ? ` on ${when(selected.reviewedAt)}` : ""}. It cannot be decided again.
                {selected.status === "accepted" &&
                  " To remove the teacher role later, use the Teacher switch on the member's page under Members."}
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("accepted")}
                  className="rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90 disabled:opacity-60"
                >
                  Approve as teacher
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("declined")}
                  className="rounded-lg border border-red-800/40 px-5 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                >
                  Decline
                </button>
                {selected.status === "submitted" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide("under_review")}
                    className="rounded-lg border border-primary-green/30 px-5 py-2.5 text-sm font-semibold text-primary-green hover:bg-primary-green/5 disabled:opacity-60"
                  >
                    Mark under review
                  </button>
                )}
              </div>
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

export default TeacherApplicationsReview;
