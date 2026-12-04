import Link from "next/link";
import { FIELDS } from "@/constant/academyData";
import type { TeacherCourse } from "@/lib/academy-teacher-dashboard";

export const STATUS_TEXT: Record<string, string> = {
  published: "Published",
  coming_soon: "Coming soon",
  draft: "Draft",
};

export const REVISION_LABEL: Record<string, { text: string; tone: string }> = {
  pending: { text: "Waiting for review", tone: "bg-amber-100 text-amber-800 border-amber-300" },
  approved: { text: "Approved and published", tone: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  rejected: { text: "Not approved", tone: "bg-stone-100 text-stone-700 border-stone-300" },
  withdrawn: { text: "Withdrawn", tone: "bg-stone-100 text-stone-600 border-stone-300" },
};

export const fieldTitle = (id: string) => FIELDS.find((f) => f.id === id)?.title ?? id;

const count = (course: TeacherCourse, status: string) => course.revisions.filter((r) => r.status === status).length;

/** The teacher's landing page: only the courses assigned to them, with a summary of their own lesson submissions. */
const TeacherDashboard = ({ courses, name }: { courses: TeacherCourse[]; name: string }) => (
  <div>
    <p className="max-w-2xl text-base text-text-dark">
      Welcome{name ? `, ${name.split(" ")[0]}` : ""}. You can see and work on the courses an administrator has assigned
      to you. Lessons you write or change are reviewed by an administrator before anyone can see them.
    </p>

    {courses.length === 0 ? (
      <div className="mt-8 rounded-xl border border-primary-gold/30 bg-white-color p-6">
        <h2 className="font-heading text-xl font-semibold text-primary-green">No courses assigned yet</h2>
        <p className="mt-2 text-sm text-text-dark">
          Your teacher application has been approved, but you have not been given a course yet. An administrator will
          assign one to you. Nothing else is needed from you for now.
        </p>
      </div>
    ) : (
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {courses.map((course) => (
          <li key={course.id} className="rounded-xl border border-primary-green/10 bg-white-color p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold text-primary-green">{course.title}</h2>
              <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-card-heading">
                {STATUS_TEXT[course.status] ?? course.status}
              </span>
            </div>
            <p className="mt-1 text-xs text-text-grey">
              {[fieldTitle(course.field), course.level, course.duration].filter(Boolean).join(" · ")}
            </p>
            {course.summary && <p className="mt-3 text-sm text-text-dark">{course.summary}</p>}
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-cream p-2">
                <dt className="text-text-grey">Lessons</dt>
                <dd className="text-base font-semibold text-card-heading">{course.lessons.length}</dd>
              </div>
              <div className="rounded-lg bg-cream p-2">
                <dt className="text-text-grey">Waiting for review</dt>
                <dd className="text-base font-semibold text-card-heading">{count(course, "pending")}</dd>
              </div>
              <div className="rounded-lg bg-cream p-2">
                <dt className="text-text-grey">Not approved</dt>
                <dd className="text-base font-semibold text-card-heading">{count(course, "rejected")}</dd>
              </div>
            </dl>
            <Link
              href={`/academy/teacher/courses/${course.id}`}
              className="mt-4 inline-flex rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90"
            >
              Open course
            </Link>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default TeacherDashboard;
