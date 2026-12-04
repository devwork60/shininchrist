"use client";

import Link from "next/link";
import { useState } from "react";
import type { LearnerCourse } from "@/lib/academy-learner-dashboard";
import { ProgressBar, when, whenTime } from "./learnerFormat";

const STATUS_TEXT: Record<string, string> = {
  pending: "Waiting for approval",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
  active: "Enrolled",
};

/** The member's own courses: active ones (with classes and progress), pending requests, and past requests. */
const LearnerDashboard = ({ initial, activeMember }: { initial: LearnerCourse[]; activeMember: boolean }) => {
  const [courses, setCourses] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const active = courses.filter((c) => c.status === "active");
  const pending = courses.filter((c) => c.status === "pending");
  const past = courses.filter((c) => c.status === "rejected" || c.status === "withdrawn");

  const withdraw = async (course: LearnerCourse) => {
    if (!window.confirm(`Withdraw your request for "${course.courseTitle}"?`)) return;
    setBusy(course.courseId);
    setMessage(null);
    const res = await fetch(`/api/academy/courses/${course.courseId}/enrollment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "withdraw" }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (res.ok) {
      setCourses((prev) => prev.map((c) => (c.courseId === course.courseId ? { ...c, status: "withdrawn" } : c)));
      setMessage({ ok: true, text: "Request withdrawn." });
    } else {
      setMessage({ ok: false, text: data.error ?? "Could not withdraw. Please try again." });
    }
  };

  if (courses.length === 0)
    return (
      <div className="rounded-xl border border-primary-gold/30 bg-white-color p-6">
        <h2 className="font-heading text-xl font-semibold text-primary-green">No courses yet</h2>
        <p className="mt-2 text-sm text-text-dark">
          Open a course and choose &ldquo;Request enrollment&rdquo; to join it.
        </p>
        <Link href="/academy/courses" className="mt-4 inline-flex rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90">
          Browse courses
        </Link>
      </div>
    );

  return (
    <div className="grid gap-10">
      {!activeMember && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Your membership is not active right now, so live classes, attendance and progress are hidden.{" "}
          <Link href="/account" className="font-semibold underline">
            Check your membership
          </Link>
          .
        </p>
      )}
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-primary-green" : "text-red-800"}`}>
          {message.text}
        </p>
      )}

      <section aria-label="Active courses">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Active courses ({active.length})</h2>
        {active.length === 0 ? (
          <p className="mt-3 text-sm text-text-grey">You are not enrolled in a course yet.</p>
        ) : (
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {active.map((c) => {
              const next = c.liveClasses.find((l) => l.upcoming);
              const present = c.attendance.filter((a) => a.status === "present" || a.status === "late").length;
              return (
                <li key={c.courseId} className="rounded-xl border border-primary-green/10 bg-white-color p-5">
                  <h3 className="font-heading text-lg font-semibold text-card-heading">{c.courseTitle}</h3>
                  {c.unlocked && c.progress ? (
                    <div className="mt-3 grid gap-3 text-sm">
                      <ProgressBar completed={c.progress.completed} total={c.progress.total} />
                      <p className="text-text-dark">
                        {next ? (
                          <>
                            Next live class: <strong>{next.title}</strong>, {whenTime(next.startsAt)}
                          </>
                        ) : (
                          "No live class scheduled yet."
                        )}
                      </p>
                      <p className="text-text-grey">
                        Attendance: {present} of {c.attendance.length} classes marked
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-text-grey">Hidden while your membership is not active.</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link href={`/academy/my-courses/${c.courseId}`} className="inline-flex rounded-lg bg-primary-green px-4 py-2 text-sm font-semibold text-white-color hover:opacity-90">
                      Open course dashboard
                    </Link>
                    <Link href={`/academy/courses/${c.courseId}`} className="inline-flex rounded-lg border border-primary-green/30 px-4 py-2 text-sm font-semibold text-primary-green hover:bg-primary-green/5">
                      Lessons
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Pending requests">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Pending requests ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-text-grey">No requests waiting for approval.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {pending.map((c) => (
              <li key={c.courseId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-green/10 bg-white-color p-4">
                <div>
                  <p className="font-semibold text-card-heading">{c.courseTitle}</p>
                  <p className="text-xs text-text-grey">
                    {STATUS_TEXT.pending} · asked {when(c.requestedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy === c.courseId}
                  onClick={() => withdraw(c)}
                  className="rounded-lg border border-red-800/40 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                >
                  Withdraw request
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section aria-label="Past requests">
          <h2 className="font-heading text-xl font-semibold text-primary-green">Past and declined ({past.length})</h2>
          <ul className="mt-3 grid gap-3">
            {past.map((c) => (
              <li key={c.courseId} className="rounded-xl border border-primary-green/10 bg-white-color p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-card-heading">{c.courseTitle}</p>
                    <p className="text-xs text-text-grey">
                      {STATUS_TEXT[c.status]}
                      {c.decidedAt ? ` · ${when(c.decidedAt)}` : ""}
                    </p>
                  </div>
                  {c.courseStatus === "published" && (
                    <Link href={`/academy/courses/${c.courseId}`} className="text-sm font-semibold text-primary-green underline">
                      Request again on the course page
                    </Link>
                  )}
                </div>
                {c.decisionNote && (
                  <p className="mt-2 rounded-md bg-cream p-3 text-sm text-text-dark">
                    <span className="font-semibold">Note from the administrator: </span>
                    {c.decisionNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default LearnerDashboard;
