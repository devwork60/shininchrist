import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import ClassAttendanceManager from "@/components/pages/admin-page/ClassAttendanceManager";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getAdminClassAttendance } from "@/lib/academy-attendance";
import { getAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Attendance | ShininChrist Admin",
  robots: { index: false },
};

const AttendancePage = async ({ params }: { params: Promise<{ classId: string }> }) => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();
  const { classId } = await params;
  const data = await getAdminClassAttendance(classId);
  if (!data) notFound();

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Attendance
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Admin", href: "/admin/members" },
              { label: "Live classes", href: "/admin/academy/live-classes" },
              { label: "Attendance", href: `/admin/academy/live-classes/${classId}/attendance` },
            ]}
          />
        </div>
        <div className="mt-6">
          <ClassAttendanceManager initial={data} />
        </div>
      </div>
    </main>
  );
};

export default AttendancePage;
