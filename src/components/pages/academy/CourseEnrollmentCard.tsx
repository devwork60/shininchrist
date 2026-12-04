"use client";

import Link from "next/link";
import { useState } from "react";
import type { EnrollmentView } from "@/lib/academy-enrollments";

const BADGE: Record<string, { text: string; tone: string }> = {
  pending: { text: "Enrollment pending admin approval", tone: "bg-amber-100 text-amber-800 border-amber-300" },
  active: { text: "Enrolled (active)", tone: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  rejected: { text: "Request not approved", tone: "bg-stone-100 text-stone-700 border-stone-300" },
  withdrawn: { text: "Withdrawn", tone: "bg-stone-100 text-stone-700 border-stone-300" },
};

const button =
  "inline-flex rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-60";

/**
 * Course enrolment for one published course. Reading the lessons stays open to every active member; enrolling adds the
 * course's live classes, attendance and progress (an administrator approves each request).
 */
const CourseEnrollmentCard = ({
  courseId,
  signedIn,
  activeMember,
  initial,
}: {
  courseId: string;
  signedIn: boolean;
  /** True when the signed-in person's membership is active. */
  activeMember: boolean;
  initial: EnrollmentView;
}) => {
  const [enrollment, setEnrollment] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const url = `/api/academy/courses/${courseId}/enrollment`;

  const call = async (method: "POST" | "PATCH", body?: unknown, success?: string) => {
    setBusy(true);
    setMessage(null);
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok && data.enrollment) {
      setEnrollment(data.enrollment as EnrollmentView);
      setMessage(success ? { ok: true, text: success } : null);
    } else {
      setMessage({ ok: false, text: data.error ?? "Something went wrong. Please try again." });
    }
  };

  const request = () =>
    call("POST", undefined, "Request sent. An administrator will review it.");
  const withdraw = () => {
    if (!window.confirm("Withdraw from this course? You can ask again later.")) return;
    void call("PATCH", { action: "withdraw" }, "Withdrawn. You can ask to join again whenever you like.");
  };

  const badge = BADGE[enrollment.status];

  return (
    <section aria-label="Course enrollment" className="mt-8 rounded-xl border border-primary-gold/30 bg-white-color p-5">
      <h2 className="font-heading text-xl font-semibold text-primary-green">Enroll in this course</h2>
      <p className="mt-1 text-sm text-text-dark">
        Every active member can read the lessons. Enrolling also gives you this course&apos;s live classes, your attendance
        and your progress. An administrator approves each request.
      </p>

      {!signedIn ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href={`/login?next=${encodeURIComponent(`/academy/courses/${courseId}`)}`}
            className={`${button} bg-primary-green text-white-color hover:opacity-90`}
          >
            Log in to enroll
          </Link>
          <Link href="/join" className={`${button} border border-primary-green/30 text-primary-green hover:bg-primary-green/5`}>
            Join ShininChrist
          </Link>
        </div>
      ) : !activeMember && enrollment.status !== "active" ? (
        <p className="mt-4 rounded-md bg-cream p-3 text-sm text-text-dark">
          You can request enrollment once your membership is active.{" "}
          <Link href="/account" className="font-semibold text-primary-green underline">
            Check your membership
          </Link>
          .
        </p>
      ) : (
        <div className="mt-4 grid gap-3">
          {badge && (
            <div>
              <span className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${badge.tone}`}>{badge.text}</span>
            </div>
          )}
          {enrollment.status === "rejected" && enrollment.decisionNote && (
            <p className="rounded-md bg-cream p-3 text-sm text-text-dark">
              <span className="font-semibold">Note from the administrator: </span>
              {enrollment.decisionNote}
            </p>
          )}
          {(enrollment.status === "active" || enrollment.status === "pending") && (
            <p className="text-sm text-text-dark">
              {enrollment.status === "active"
                ? "You are enrolled. Your live classes, attendance and progress are on your course dashboard."
                : "You can follow your request on your Academy dashboard."}{" "}
              <Link
                href={enrollment.status === "active" ? `/academy/my-courses/${courseId}` : "/academy/my-courses"}
                className="font-semibold text-primary-green underline"
              >
                {enrollment.status === "active" ? "Open course dashboard" : "My Academy courses"}
              </Link>
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {(enrollment.status === "none" || enrollment.status === "rejected" || enrollment.status === "withdrawn") && (
              <button
                type="button"
                disabled={busy || !activeMember}
                onClick={request}
                className={`${button} bg-primary-green text-white-color hover:opacity-90`}
              >
                {enrollment.status === "none" ? "Request enrollment" : "Request enrollment again"}
              </button>
            )}
            {(enrollment.status === "pending" || enrollment.status === "active") && (
              <button
                type="button"
                disabled={busy}
                onClick={withdraw}
                className={`${button} border border-red-800/40 text-red-800 hover:bg-red-50`}
              >
                {enrollment.status === "pending" ? "Withdraw request" : "Withdraw from course"}
              </button>
            )}
          </div>
        </div>
      )}
      {message && (
        <p role="status" className={`mt-3 text-sm ${message.ok ? "text-primary-green" : "text-red-800"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
};

export default CourseEnrollmentCard;
