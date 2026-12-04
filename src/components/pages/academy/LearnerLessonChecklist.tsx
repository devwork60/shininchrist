"use client";

import Link from "next/link";
import { useState } from "react";
import { ProgressBar } from "./learnerFormat";

/** The lesson list with a "Mark complete" toggle per lesson. Shown only for an active enrolment and membership. */
const LearnerLessonChecklist = ({
  courseId,
  lessons: initial,
}: {
  courseId: string;
  lessons: { id: string; title: string; completed: boolean }[];
}) => {
  const [lessons, setLessons] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const completed = lessons.filter((l) => l.completed).length;

  const toggle = async (lessonId: string, next: boolean) => {
    setBusy(lessonId);
    setError(null);
    const res = await fetch(`/api/academy/my-courses/${courseId}/lessons/${lessonId}/progress`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: next }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (res.ok && data.progress) {
      const done = new Set<string>(data.progress.completedLessonIds);
      setLessons((prev) => prev.map((l) => ({ ...l, completed: done.has(l.id) })));
    } else {
      setError(data.error ?? "Could not save your progress. Please try again.");
    }
  };

  return (
    <>
      <ProgressBar completed={completed} total={lessons.length} />
      {lessons.length === 0 ? (
        <p className="mt-4 text-sm text-text-grey">This course has no lessons yet.</p>
      ) : (
        <ol className="mt-4 grid gap-2 text-sm">
          {lessons.map((lesson, i) => (
            <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/academy/courses/${courseId}#${lesson.id}`} className="text-text-dark hover:underline">
                {i + 1}. {lesson.title}
              </Link>
              <button
                type="button"
                disabled={busy === lesson.id}
                aria-pressed={lesson.completed}
                onClick={() => toggle(lesson.id, !lesson.completed)}
                title={lesson.completed ? "Click to mark as not completed" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-60 ${
                  lesson.completed
                    ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                    : "border-primary-green/30 text-primary-green hover:bg-primary-green/5"
                }`}
              >
                {busy === lesson.id ? "Saving…" : lesson.completed ? "✓ Completed" : "Mark complete"}
              </button>
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p role="status" className="mt-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </>
  );
};

export default LearnerLessonChecklist;
