import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import TeacherCourseView from "@/components/pages/academy/TeacherCourseView";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getTeacherAssignedCourseDetail } from "@/lib/academy-teacher-dashboard";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Teacher course | ShininChrist Academy",
  robots: { index: false },
};

const TeacherCoursePage = async ({ params }: { params: Promise<{ courseId: string }> }) => {
  const { courseId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/academy/teacher/courses/${courseId}`)}`);
  // Must be a teacher AND have this course assigned; otherwise it is "not found" (existence is not revealed).
  const course = await getTeacherAssignedCourseDetail(user.id, courseId);
  if (!course) notFound();

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          {course.title}
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Teacher Dashboard", href: "/academy/teacher" },
              { label: course.title, href: `/academy/teacher/courses/${course.id}` },
            ]}
          />
        </div>
        <div className="mt-6">
          <TeacherCourseView course={course} />
        </div>
      </div>
    </main>
  );
};

export default TeacherCoursePage;
