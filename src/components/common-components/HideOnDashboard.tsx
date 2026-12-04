"use client";

import { usePathname } from "next/navigation";
import { isDashboardPath } from "@/lib/dashboard-paths";

/**
 * Renders its children everywhere except on the dashboards (/admin, /account, /academy/my-courses, /academy/teacher),
 * which have their own sidebar and header and so show no public footer.
 */
const HideOnDashboard = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  if (isDashboardPath(pathname)) return null;
  return <>{children}</>;
};

export default HideOnDashboard;
