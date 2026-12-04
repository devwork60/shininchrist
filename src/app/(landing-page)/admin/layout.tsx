import { notFound } from "next/navigation";
import AdminShell, { type AdminBadgeCounts } from "@/components/pages/admin-page/AdminShell";
import { getAdminUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * One frame for every /admin page: sidebar, header and workspace. The admin role is checked here on the server for the
 * whole section (each page still checks it too). Signed-out visitors are sent to log in by the proxy before this runs.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  // Small "waiting for you" numbers for the Academy menu. A failure here must never stop the page from showing.
  let counts: AdminBadgeCounts = { teacherApplications: 0, lessonRevisions: 0, enrollments: 0 };
  try {
    const [teacherApplications, lessonRevisions, enrollments] = await Promise.all([
      prisma.form_submissions.count({
        where: { type: "teacher_application", status: { in: ["submitted", "under_review"] } },
      }),
      prisma.academy_lesson_revisions.count({ where: { status: "pending" } }),
      prisma.academy_enrollments.count({ where: { status: "pending" } }),
    ]);
    counts = { teacherApplications, lessonRevisions, enrollments };
  } catch (error) {
    console.error("[admin] could not load the menu counts:", error);
  }

  return (
    <AdminShell
      adminName={admin.name || admin.email}
      isSuperAdmin={admin.roles.includes("super_admin")}
      counts={counts}
    >
      {children}
    </AdminShell>
  );
}
