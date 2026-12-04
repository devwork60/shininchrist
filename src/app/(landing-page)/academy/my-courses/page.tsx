import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LearnerDashboard from "@/components/pages/academy/LearnerDashboard";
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
    <div>
        <div className="mt-6">
          <LearnerDashboard initial={courses} activeMember={activeMember} />
        </div>
      </div>
  );
};

export default MyCoursesPage;
