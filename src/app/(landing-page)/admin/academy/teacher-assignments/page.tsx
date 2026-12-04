import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TeacherAssignmentsManager from "@/components/pages/admin-page/TeacherAssignmentsManager";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminTeacherAssignmentsData } from "@/lib/academy-teacher-assignments";
import { getAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Teacher assignments | ShininChrist Admin",
  robots: { index: false },
};

const TeacherAssignmentsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const data = await getAdminTeacherAssignmentsData();

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Give an approved teacher a published course. A teacher can only work on the courses assigned to them. Approve
          teachers under Teacher applications first.
        </CardDescSm>
        <div className="mt-8">
          <TeacherAssignmentsManager initial={data} />
        </div>
      </div>
  );
};

export default TeacherAssignmentsPage;
