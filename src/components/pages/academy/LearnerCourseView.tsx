import Link from "next/link";
import type { LearnerCourse } from "@/lib/academy-learner-dashboard";
import LearnerLessonChecklist from "./LearnerLessonChecklist";
import { when, whenTime } from "./learnerFormat";

const ATTENDANCE_TEXT: Record<string, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};

const CLASS_TEXT: Record<string, string> = {
  scheduled: "Scheduled",
  cancelled: "Cancelled",
  completed: "Completed",
};

/**
 * One of the member's courses. The server only sends classes, links, attendance and progress when the enrolment and
 * the membership are both active; otherwise this shows the request status and nothing else.
 */
const LearnerCourseView = ({ course, activeMember }: { course: LearnerCourse; activeMember: boolean }) => {
  if (!course.unlocked)
    return (
      <div className="rounded-xl border border-primary-gold/30 bg-white-color p-6 text-sm text-text-dark">
        {course.status === "active" && !activeMember ? (
          <p>
            You are enrolled, but your membership is not active right now, so live classes, attendance and progress are
            hidden.{" "}
            <Link href="/account" className="font-semibold text-primary-green underline">
              Check your membership
            </Link>
            .
          </p>
        ) : course.status === "pending" ? (
          <p>Your request (sent {when(course.requestedAt)}) is waiting for an administrator to approve it.</p>
        ) : (
          <>
            <p>
              {course.status === "rejected" ? "Your request was not approved." : "You withdrew from this course."} Live
              classes, attendance and progress are only shown while you are enrolled.
            </p>
            {course.decisionNote && (
              <p className="mt-3 rounded-md bg-cream p-3">
                <span className="font-semibold">Note from the administrator: </span>
                {course.decisionNote}
              </p>
            )}
            {course.courseStatus === "published" && (
              <Link href={`/academy/courses/${course.courseId}`} className="mt-4 inline-flex rounded-lg bg-primary-green px-5 py-2.5 font-semibold text-white-color hover:opacity-90">
                Request enrollment again
              </Link>
            )}
          </>
        )}
      </div>
    );

  const upcoming = course.liveClasses.filter((c) => c.upcoming);
  const past = course.liveClasses.filter((c) => !c.upcoming);

  return (
    <div className="grid gap-8">
      <section className="rounded-xl border border-primary-green/10 bg-white-color p-5">
        {/* Only reached when the enrolment and the membership are both active (see the early return above). */}
        <LearnerLessonChecklist courseId={course.courseId} lessons={course.lessons} />
        <Link href={`/academy/courses/${course.courseId}`} className="mt-4 inline-flex text-sm font-semibold text-primary-green underline">
          Go to the lessons
        </Link>
      </section>

      <section aria-label="Live classes">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Upcoming live classes</h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-text-grey">No live class is scheduled yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {upcoming.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-green/10 bg-white-color p-4">
                <div>
                  <p className="font-semibold text-card-heading">{c.title}</p>
                  <p className="text-xs text-text-grey">
                    {whenTime(c.startsAt)}
                    {c.provider ? ` · ${c.provider}` : ""}
                  </p>
                  {c.description && <p className="mt-1 text-sm text-text-dark">{c.description}</p>}
                </div>
                {c.joinUrl ? (
                  <a href={c.joinUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-primary-green px-4 py-2 text-sm font-semibold text-white-color hover:opacity-90">
                    Join class
                  </a>
                ) : (
                  <span className="text-xs text-text-grey">Link not added yet</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {past.length > 0 && (
          <>
            <h3 className="mt-6 font-semibold text-card-heading">Earlier classes</h3>
            <ul className="mt-2 grid gap-2 text-sm">
              {past.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white-color px-4 py-2">
                  <span>
                    {c.title} · {when(c.startsAt)} · {CLASS_TEXT[c.status]}
                  </span>
                  {c.recordingUrl && (
                    <a href={c.recordingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-green underline">
                      Watch recording
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-label="Attendance">
        <h2 className="font-heading text-xl font-semibold text-primary-green">Your attendance</h2>
        {course.attendance.length === 0 ? (
          <p className="mt-3 text-sm text-text-grey">No attendance has been recorded yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2 text-sm">
            {course.attendance.map((a) => (
              <li key={a.liveClassId} className="flex flex-wrap justify-between gap-2 rounded-md bg-white-color px-4 py-2">
                <span>
                  {a.classTitle} · {when(a.classStartsAt)}
                </span>
                <span className="font-semibold text-card-heading">{ATTENDANCE_TEXT[a.status] ?? a.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default LearnerCourseView;
