import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

const primary = "rounded-lg bg-primary-green px-5 py-2.5 text-sm font-semibold text-white-color hover:opacity-90";
const outline =
  "rounded-lg border border-primary-green/30 px-5 py-2.5 text-sm font-semibold text-primary-green hover:bg-primary-green/5";

/**
 * A slim bar under the Courses hero. Visitors get a clear Log in (existing members) and Join (new members); signed-in
 * people get My Courses, and teachers also get their Teacher Dashboard.
 */
const AcademyAccountBar = async () => {
  const user = await getCurrentUser().catch(() => null);
  return (
    <section aria-label="Your Academy account" className="border-b border-primary-green/10 bg-white-color">
      <div className="wrapper-narrow flex flex-wrap items-center justify-between gap-3 py-4">
        <p className="text-sm text-text-dark">
          {user
            ? "Welcome back. Continue your courses, or ask to join a new one from its page."
            : "Already a member? Log in to open your lessons and courses."}
        </p>
        <div className="flex flex-wrap gap-3">
          {user ? (
            <>
              <Link href="/academy/my-courses" className={primary}>
                My Courses
              </Link>
              {user.roles.includes("teacher") && (
                <Link href="/academy/teacher" className={outline}>
                  Teacher Dashboard
                </Link>
              )}
            </>
          ) : (
            <>
              <Link href={`/login?next=${encodeURIComponent("/academy/courses")}`} className={primary}>
                Log in
              </Link>
              <Link href="/join" className={outline}>
                Join ShininChrist
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default AcademyAccountBar;
