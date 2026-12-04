"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ACADEMY_GROUP,
  MONEY_SECTION,
  NAV_SECTIONS,
  describeRoute,
  isActive,
  type BadgeKey,
  type IconName,
  type NavLeaf,
} from "./adminNav";

export type AdminBadgeCounts = Record<BadgeKey, number>;

const ICONS: Record<IconName | "menu" | "close" | "chevron" | "external", React.ReactNode> = {
  overview: (<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>),
  members: (<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>),
  sessions: (<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />),
  inbox: (<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></>),
  content: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" /></>),
  daily: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>),
  library: (<><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></>),
  orders: (<><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></>),
  payments: (<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>),
  prices: (<><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><circle cx="7" cy="7" r="1" /></>),
  bank: (<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2 3 7h18z" />),
  academy: (<><path d="M22 10 12 5 2 10l10 5z" /><path d="M6 12v5c3 2 9 2 12 0v-5" /></>),
  courses: (<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>),
  teacher: (<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m16 11 2 2 4-4" /></>),
  assign: (<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>),
  revision: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></>),
  enrollment: (<><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" /></>),
  live: (<><path d="m22 8-6 4 6 4z" /><rect x="2" y="6" width="14" height="12" rx="2" /></>),
  menu: (<path d="M4 6h16M4 12h16M4 18h16" />),
  close: (<path d="M18 6 6 18M6 6l12 12" />),
  chevron: (<path d="m6 9 6 6 6-6" />),
  external: (<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />),
};

const Icon = ({ name, className = "h-[18px] w-[18px]" }: { name: keyof typeof ICONS; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden="true">
    {ICONS[name]}
  </svg>
);

const Badge = ({ count }: { count: number }) =>
  count > 0 ? (
    <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary-gold px-1.5 text-[11px] font-bold leading-5 text-white-color" aria-label={`${count} waiting`}>
      {count > 99 ? "99+" : count}
    </span>
  ) : null;

/**
 * The admin dashboard frame: a left sidebar (a slide-over drawer under 1024px), a sticky 64px header with the page
 * title and breadcrumb, and the workspace. The public site's header and footer are not shown under /admin.
 */
const AdminShell = ({
  adminName,
  isSuperAdmin,
  counts,
  children,
}: {
  adminName: string;
  isSuperAdmin: boolean;
  counts: AdminBadgeCounts;
  children: React.ReactNode;
}) => {
  const pathname = usePathname();
  const router = useRouter();
  // The drawer is "open for" one page: moving to another page closes it without any effect needed.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  const drawerOpen = drawerFor === pathname;
  const [flipAcademy, setFlipAcademy] = useState(false);
  const academyOpen = pathname.startsWith(ACADEMY_GROUP.basePath) !== flipAcademy;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { title, crumbs } = describeRoute(pathname);
  const academyWaiting = counts.teacherApplications + counts.lessonRevisions + counts.enrollments;

  // Keep the current page's menu item in view when the menu is long (desktop sidebar or the open drawer).
  useEffect(() => {
    document.querySelectorAll('nav[aria-label="Admin"] [aria-current="page"]').forEach((el) => el.scrollIntoView({ block: "nearest" }));
  }, [pathname, drawerOpen, flipAcademy]);

  useEffect(() => {
    if (!drawerOpen && !menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerFor(null);
        setMenuOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    const previous = document.body.style.overflow;
    if (drawerOpen) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
      document.body.style.overflow = previous;
    };
  }, [drawerOpen, menuOpen]);

  const linkClass = (active: boolean, child = false) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
      child ? "min-h-10 px-2 text-[13px]" : "min-h-11"
    } ${
      active
        ? child
          ? "bg-primary-green/10 text-primary-green"
          : "bg-primary-green text-white-color"
        : "text-text-dark hover:bg-cream hover:text-primary-green"
    }`;

  const renderLeaf = (item: NavLeaf, child = false) => {
    const active = isActive(item, pathname);
    return (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`${linkClass(active, child)} ${child && active ? "border-l-2 border-primary-gold" : child ? "border-l-2 border-transparent" : ""}`}
      >
        <Icon name={item.icon} className={child ? "h-4 w-4" : undefined} />
        <span className="truncate">{item.label}</span>
        {item.badge && <Badge count={counts[item.badge]} />}
      </Link>
    );
  };

  const renderSection = (section: { label?: string; items: NavLeaf[] }) => (
    <div key={section.label ?? section.items[0]?.href}>
      {section.label && (
        <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-text-grey">{section.label}</p>
      )}
      <ul className="space-y-1">
        {section.items.map((item) => (
          <li key={item.href}>
            {renderLeaf(item)}
          </li>
        ))}
      </ul>
    </div>
  );

  const signOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => null);
    router.push("/");
    router.refresh();
  };

  const sidebar = (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-black/10 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-green font-heading text-sm font-bold text-white-color">SC</span>
        <div className="leading-tight">
          <p className="font-heading text-base font-bold text-primary-green">ShininChrist</p>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-gold">Admin</p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_SECTIONS.map((section) => renderSection(section))}

        <div>
          <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-text-grey">Learning</p>
          <button
            type="button"
            onClick={() => setFlipAcademy((v) => !v)}
            aria-expanded={academyOpen}
            aria-controls="admin-academy-menu"
            className={`${linkClass(pathname.startsWith(ACADEMY_GROUP.basePath) && !academyOpen)} w-full text-left`}
          >
            <Icon name={ACADEMY_GROUP.icon} />
            <span>{ACADEMY_GROUP.label}</span>
            {!academyOpen && <Badge count={academyWaiting} />}
            <Icon name="chevron" className={`ml-auto h-4 w-4 transition-transform ${academyOpen ? "rotate-180" : ""}`} />
          </button>
          {academyOpen && (
            <ul id="admin-academy-menu" className="mt-1 ml-4 space-y-1 border-l border-black/10 pl-1">
              {ACADEMY_GROUP.items.map((item) => (
                <li key={item.href}>
                  {renderLeaf(item, true)}
                </li>
              ))}
            </ul>
          )}
        </div>

        {renderSection(MONEY_SECTION)}
      </div>

      <div className="shrink-0 border-t border-black/10 p-3">
        <Link href="/account" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream hover:text-primary-green">
          <Icon name="members" />
          My Profile
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-cream">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white-color focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-green">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-black/10 bg-white-color lg:block">{sidebar}</aside>

      {/* Mobile / tablet drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setDrawerFor(null)} />
          <aside className="absolute inset-y-0 left-0 w-[min(260px,85vw)] bg-white-color shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setDrawerFor(null)}
              className="absolute right-2 top-3 flex h-10 w-10 items-center justify-center rounded-md text-text-dark hover:bg-cream"
            >
              <Icon name="close" className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-black/10 bg-white-color/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setDrawerFor(pathname)}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-primary-green hover:bg-cream lg:hidden"
          >
            <Icon name="menu" className="h-6 w-6" />
          </button>

          <div className="min-w-0 flex-1">
            <nav aria-label="Breadcrumb" className="hidden text-xs text-text-grey sm:block">
              <ol className="flex flex-wrap items-center gap-1">
                {crumbs.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                    {i > 0 && <span aria-hidden="true">/</span>}
                    {c.href && i < crumbs.length - 1 ? (
                      <Link href={c.href} className="hover:text-primary-green hover:underline">{c.label}</Link>
                    ) : (
                      <span className={i === crumbs.length - 1 ? "font-semibold text-text-dark" : ""}>{c.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
            <h1 className="truncate font-heading text-lg font-bold leading-tight text-primary-green sm:text-xl">{title}</h1>
          </div>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden min-h-10 items-center gap-1.5 rounded-lg border border-primary-green/25 px-3 text-sm font-semibold text-primary-green hover:bg-cream sm:inline-flex"
          >
            View Website
            <Icon name="external" className="h-3.5 w-3.5" />
          </a>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex min-h-10 items-center gap-2 rounded-full border border-primary-gold/40 bg-white-color py-1 pl-1 pr-3 text-left hover:bg-cream"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-green text-xs font-bold uppercase text-white-color">
                {(adminName.trim()[0] ?? "A").toUpperCase()}
              </span>
              <span className="hidden max-w-36 leading-tight sm:block">
                <span className="block truncate text-xs font-semibold text-text-dark">{adminName}</span>
                <span className="block text-[10px] font-bold uppercase tracking-wide text-primary-gold">{isSuperAdmin ? "Super Admin" : "Admin"}</span>
              </span>
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-12 z-40 w-52 rounded-xl border border-black/10 bg-white-color p-1.5 shadow-lg">
                <a role="menuitem" href="/" target="_blank" rel="noopener noreferrer" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream sm:hidden">View Website</a>
                <Link role="menuitem" href="/account" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream">My Profile</Link>
                <button role="menuitem" type="button" onClick={signOut} className="flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-red-800 hover:bg-red-50">Sign out</button>
              </div>
            )}
          </div>
        </header>

        <main id="admin-main" className="flex-1">
          {/* min-w-0 on grid items lets cards shrink to the screen instead of widening the page around long emails, names and links. */}
          <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-8 [&_.grid>*]:min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default AdminShell;
