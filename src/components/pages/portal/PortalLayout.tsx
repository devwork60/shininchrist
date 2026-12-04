import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PortalShell from "./PortalShell";

/**
 * Server side of the member / student / teacher dashboard frame. The person and their roles are read here, on the server,
 * so the menu only ever shows what they are allowed to open (each page and API still checks access itself).
 * Signed-out visitors are sent to log in by the proxy first; this is the fallback.
 */
const PortalLayout = async ({ children }: { children: React.ReactNode }) => {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect("/login?next=/account");

  // Only used for the small number beside "My Courses". A failure must never stop the page from showing.
  let activeCourses = 0;
  try {
    activeCourses = await prisma.academy_enrollments.count({ where: { user_id: user.id, status: "active" } });
  } catch (error) {
    console.error("[portal] could not count active courses:", error);
  }

  return (
    <PortalShell
      userName={user.name || user.email}
      isTeacher={user.roles.includes("teacher")}
      isAdmin={user.isAdmin}
      isSuperAdmin={user.roles.includes("super_admin")}
      activeCourses={activeCourses}
    >
      {children}
    </PortalShell>
  );
};

export default PortalLayout;
