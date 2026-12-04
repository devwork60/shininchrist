import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import LearnerCourseView from "@/components/pages/academy/LearnerCourseView";
import { getLearnerCourseDetail } from "@/lib/academy-learner-dashboard";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "My course | ShininChrist Academy",
  robots: { index: false },
};

const MyCoursePage = async ({ params }: { params: Promise<{ courseId: string }> }) => {
  const { courseId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/academy/my-courses/${courseId}`)}`);
  // Only the member's own enrolment; a course they never asked to join is "not found".
  const detail = await getLearnerCourseDetail(user.id, courseId);
  if (!detail) notFound();
  const { course, activeMember } = detail;

  return (
    <div>
        <h2 className="font-heading text-2xl font-semibold text-primary-green">{course.courseTitle}</h2>
        <div className="mt-6">
          <LearnerCourseView course={course} activeMember={activeMember} />
        </div>
      </div>
  );
};

export default MyCoursePage;
