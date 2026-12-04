import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import TeacherCourseView from "@/components/pages/academy/TeacherCourseView";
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
    <div>
        <h2 className="font-heading text-2xl font-semibold text-primary-green">{course.title}</h2>
        <div className="mt-6">
          <TeacherCourseView course={course} />
        </div>
      </div>
  );
};

export default TeacherCoursePage;
