import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ClassAttendanceManager from "@/components/pages/admin-page/ClassAttendanceManager";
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
    <div>
        <div className="mt-6">
          <ClassAttendanceManager initial={data} />
        </div>
      </div>
  );
};

export default AttendancePage;
