import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import LearnerCourseView from "@/components/pages/academy/LearnerCourseView";
import MainHeading from "@/components/pages/typography/MainHeading";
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
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          {course.courseTitle}
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "My Academy courses", href: "/academy/my-courses" },
              { label: course.courseTitle, href: `/academy/my-courses/${course.courseId}` },
            ]}
          />
        </div>
        <div className="mt-6">
          <LearnerCourseView course={course} activeMember={activeMember} />
        </div>
      </div>
    </main>
  );
};

export default MyCoursePage;
