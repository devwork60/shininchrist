import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import LearnerDashboard from "@/components/pages/academy/LearnerDashboard";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getLearnerDashboardData } from "@/lib/academy-learner-dashboard";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "My Academy courses | ShininChrist",
  robots: { index: false },
};

const MyCoursesPage = async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/academy/my-courses");
  const { activeMember, courses } = await getLearnerDashboardData(user.id);

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          My Academy courses
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Member Dashboard", href: "/account" },
              { label: "My Academy courses", href: "/academy/my-courses" },
            ]}
          />
        </div>
        <div className="mt-6">
          <LearnerDashboard initial={courses} activeMember={activeMember} />
        </div>
      </div>
    </main>
  );
};

export default MyCoursesPage;
