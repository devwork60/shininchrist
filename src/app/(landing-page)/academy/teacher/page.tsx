import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import TeacherDashboard from "@/components/pages/academy/TeacherDashboard";
import MainHeading from "@/components/pages/typography/MainHeading";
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
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Teacher Dashboard
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Member Dashboard", href: "/account" },
              { label: "Teacher Dashboard", href: "/academy/teacher" },
            ]}
          />
        </div>
        <div className="mt-6">
          <TeacherDashboard courses={courses} name={user.name} />
        </div>
      </div>
    </main>
  );
};

export default TeacherDashboardPage;
