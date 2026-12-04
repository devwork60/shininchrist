/**
 * The signed-in dashboards that have their own sidebar and header. The public site's navbar and footer are hidden on these
 * (see HideOnDashboard and Navbar). A path matches itself and anything below it, so "/academy/teachers" (the public
 * Teachers page) is NOT a dashboard path even though it starts with "/academy/teacher".
 * Plain module: safe to import from server and client code.
 */
export const DASHBOARD_ROOTS = ["/admin", "/account", "/academy/my-courses", "/academy/teacher"] as const;

export const isDashboardPath = (pathname: string) =>
  DASHBOARD_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`));
