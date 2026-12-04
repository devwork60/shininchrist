/**
 * The member / student / teacher dashboard menu and its page titles. The menu depends on the signed-in person's roles
 * (decided on the server and passed in), so a student never sees Teaching and a non-admin never sees the Admin switch.
 * Plain module (no "use client").
 */

export type PortalIcon = "profile" | "courses" | "browse" | "teacher" | "apply" | "admin";

export interface PortalLeaf {
  label: string;
  href: string;
  icon: PortalIcon;
  /** Path prefixes that keep this item highlighted. Leave out for items that leave the dashboard. */
  activePrefixes?: string[];
  badge?: "activeCourses";
  /** A quieter style, for an optional action such as "Apply to Teach". */
  subtle?: boolean;
}

export interface PortalSection {
  label: string;
  items: PortalLeaf[];
}

export const buildPortalNav = ({ isTeacher, isAdmin }: { isTeacher: boolean; isAdmin: boolean }): PortalSection[] => {
  const sections: PortalSection[] = [
    { label: "Profile & Account", items: [{ label: "My Profile", href: "/account", icon: "profile", activePrefixes: ["/account"] }] },
    {
      label: "Learning",
      items: [
        { label: "My Courses", href: "/academy/my-courses", icon: "courses", activePrefixes: ["/academy/my-courses"], badge: "activeCourses" },
        { label: "Browse Academy Courses", href: "/academy/courses", icon: "browse" },
      ],
    },
    {
      label: "Teaching",
      items: isTeacher
        ? [{ label: "Teacher Dashboard", href: "/academy/teacher", icon: "teacher", activePrefixes: ["/academy/teacher"] }]
        : [{ label: "Apply to Teach", href: "/academy/teachers#apply", icon: "apply", subtle: true }],
    },
  ];
  if (isAdmin) sections.push({ label: "Administration", items: [{ label: "Admin Portal →", href: "/admin", icon: "admin" }] });
  return sections;
};

export const isPortalActive = (item: PortalLeaf, pathname: string) =>
  (item.activePrefixes ?? []).some((p) => pathname === p || pathname.startsWith(`${p}/`));

export interface PortalCrumb {
  label: string;
  href?: string;
}

const ROOT: PortalCrumb = { label: "My Account", href: "/account" };

/** The header title and breadcrumb for the current dashboard page. */
export const describePortalRoute = (pathname: string): { title: string; crumbs: PortalCrumb[] } => {
  const p = pathname.replace(/\/+$/, "") || "/account";
  if (p === "/account") return { title: "My Profile", crumbs: [ROOT, { label: "My Profile" }] };
  if (p === "/academy/my-courses") return { title: "My Courses", crumbs: [ROOT, { label: "My Courses" }] };
  if (/^\/academy\/my-courses\/[^/]+$/.test(p))
    return { title: "My Course", crumbs: [ROOT, { label: "My Courses", href: "/academy/my-courses" }, { label: "Course" }] };
  if (p === "/academy/teacher") return { title: "Teacher Dashboard", crumbs: [ROOT, { label: "Teacher Dashboard" }] };
  if (/^\/academy\/teacher\/courses\/[^/]+$/.test(p))
    return { title: "Teacher Course", crumbs: [ROOT, { label: "Teacher Dashboard", href: "/academy/teacher" }, { label: "Course" }] };
  return { title: "My Account", crumbs: [ROOT] };
};
