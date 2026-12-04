import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import TeacherDashboard from "@/components/pages/academy/TeacherDashboard";
import { getTeacherAssignedCourses } from "@/lib/academy-teacher-dashboard";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Teacher Dashboard | ShininChrist Academy",
  robots: { index: false },
};

const TeacherDashboardPage = async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/academy/teacher");
  // Only approved teachers: the role is read from the database, and everyone else sees "not found".
  const courses = await getTeacherAssignedCourses(user.id);
  if (!courses) notFound();

  return (
    <div>
        <div className="mt-6">
          <TeacherDashboard courses={courses} name={user.name} />
        </div>
      </div>
  );
};

export default TeacherDashboardPage;
