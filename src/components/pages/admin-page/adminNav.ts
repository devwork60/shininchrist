/**
 * The admin sidebar's menu and the page titles / breadcrumbs, in one place. Every /admin page is listed here, so
 * none is orphaned. Plain module (no "use client") so both the server layout and the client shell can import it.
 */

export type IconName =
  | "overview" | "members" | "sessions" | "inbox" | "content" | "daily" | "library" | "orders" | "payments"
  | "prices" | "bank" | "academy" | "courses" | "teacher" | "assign" | "revision" | "enrollment" | "live";

export type BadgeKey = "teacherApplications" | "lessonRevisions" | "enrollments";

export interface NavLeaf {
  label: string;
  href: string;
  icon: IconName;
  /** Which path prefixes keep this item highlighted. Defaults to the href itself (and anything below it). */
  activePrefixes?: string[];
  /** Highlight only on the exact href (used where a sibling lives below it). */
  exact?: boolean;
  badge?: BadgeKey;
}

export interface NavSection {
  label?: string;
  items: NavLeaf[];
}

export const NAV_SECTIONS: NavSection[] = [
  { items: [{ label: "Overview", href: "/admin", icon: "overview", exact: true }] },
  {
    label: "People",
    items: [
      { label: "Members", href: "/admin/members", icon: "members" },
      { label: "Sessions", href: "/admin/sessions", icon: "sessions" },
    ],
  },
  { label: "Inbox", items: [{ label: "Form Submissions", href: "/admin/submissions", icon: "inbox" }] },
  {
    label: "Website",
    items: [
      { label: "Site Content", href: "/admin/content", icon: "content" },
      { label: "Daily", href: "/admin/daily", icon: "daily" },
      { label: "Library", href: "/admin/library", icon: "library" },
    ],
  },
];

/** Shown after the Academy group, so the Academy menu is near the top of the sidebar. */
export const MONEY_SECTION: NavSection = {
  label: "Money & Orders",
  items: [
    { label: "Orders", href: "/admin/orders", icon: "orders" },
    { label: "Payments", href: "/admin/payments", icon: "payments" },
    { label: "Prices", href: "/admin/prices", icon: "prices" },
    { label: "Bank Accounts", href: "/admin/bank-accounts", icon: "bank" },
  ],
};

export const ACADEMY_GROUP = {
  label: "Academy",
  icon: "academy" as IconName,
  basePath: "/admin/academy",
  items: [
    { label: "Courses & Lessons", href: "/admin/academy", icon: "courses", exact: true },
    { label: "Teacher Applications", href: "/admin/academy/teacher-applications", icon: "teacher", badge: "teacherApplications" },
    { label: "Teacher Assignments", href: "/admin/academy/teacher-assignments", icon: "assign" },
    { label: "Lesson Revisions", href: "/admin/academy/lesson-revisions", icon: "revision", badge: "lessonRevisions" },
    { label: "Enrollments", href: "/admin/academy/enrollments", icon: "enrollment", badge: "enrollments" },
    // Stays highlighted on /admin/academy/live-classes/[classId]/attendance too.
    { label: "Live Classes", href: "/admin/academy/live-classes", icon: "live" },
  ] as NavLeaf[],
};

/** Is this menu item the current page? */
export const isActive = (item: NavLeaf, pathname: string) => {
  if (item.exact) return pathname === item.href;
  const prefixes = item.activePrefixes ?? [item.href];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
};

export interface Crumb {
  label: string;
  href?: string;
}

const ADMIN: Crumb = { label: "Admin", href: "/admin" };
const ACADEMY: Crumb = { label: "Academy", href: "/admin/academy" };

const TITLES: Record<string, { title: string; crumbs: Crumb[] }> = {
  "/admin": { title: "Overview", crumbs: [ADMIN] },
  "/admin/members": { title: "Members", crumbs: [ADMIN, { label: "Members" }] },
  "/admin/sessions": { title: "Sessions", crumbs: [ADMIN, { label: "Sessions" }] },
  "/admin/submissions": { title: "Form Submissions", crumbs: [ADMIN, { label: "Form Submissions" }] },
  "/admin/content": { title: "Site Content", crumbs: [ADMIN, { label: "Site Content" }] },
  "/admin/daily": { title: "Daily", crumbs: [ADMIN, { label: "Daily" }] },
  "/admin/library": { title: "Library", crumbs: [ADMIN, { label: "Library" }] },
  "/admin/orders": { title: "Orders", crumbs: [ADMIN, { label: "Orders" }] },
  "/admin/payments": { title: "Payments", crumbs: [ADMIN, { label: "Payments" }] },
  "/admin/prices": { title: "Prices", crumbs: [ADMIN, { label: "Prices" }] },
  "/admin/bank-accounts": { title: "Bank Accounts", crumbs: [ADMIN, { label: "Bank Accounts" }] },
  "/admin/academy": { title: "Courses & Lessons", crumbs: [ADMIN, { label: "Academy" }, { label: "Courses & Lessons" }] },
  "/admin/academy/teacher-applications": { title: "Teacher Applications", crumbs: [ADMIN, ACADEMY, { label: "Teacher Applications" }] },
  "/admin/academy/teacher-assignments": { title: "Teacher Assignments", crumbs: [ADMIN, ACADEMY, { label: "Teacher Assignments" }] },
  "/admin/academy/lesson-revisions": { title: "Lesson Revisions", crumbs: [ADMIN, ACADEMY, { label: "Lesson Revisions" }] },
  "/admin/academy/enrollments": { title: "Enrollments", crumbs: [ADMIN, ACADEMY, { label: "Enrollments" }] },
  "/admin/academy/live-classes": { title: "Live Classes", crumbs: [ADMIN, ACADEMY, { label: "Live Classes" }] },
};

/** The header's title and breadcrumb for the current page (including the pages with an id in the address). */
export const describeRoute = (pathname: string): { title: string; crumbs: Crumb[] } => {
  const clean = pathname.replace(/\/+$/, "") || "/admin";
  if (TITLES[clean]) return TITLES[clean];
  if (/^\/admin\/members\/[^/]+$/.test(clean))
    return { title: "Member Details", crumbs: [ADMIN, { label: "Members", href: "/admin/members" }, { label: "Member Details" }] };
  if (/^\/admin\/academy\/live-classes\/[^/]+\/attendance$/.test(clean))
    return {
      title: "Attendance",
      crumbs: [ADMIN, ACADEMY, { label: "Live Classes", href: "/admin/academy/live-classes" }, { label: "Attendance" }],
    };
  return { title: "Admin", crumbs: [ADMIN] };
};
