"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buildPortalNav, describePortalRoute, isPortalActive, type PortalIcon, type PortalLeaf, type PortalSection } from "./portalNav";

const ICONS: Record<PortalIcon | "menu" | "close" | "external", React.ReactNode> = {
  profile: (<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  courses: (<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>),
  browse: (<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>),
  teacher: (<><path d="M22 10 12 5 2 10l10 5z" /><path d="M6 12v5c3 2 9 2 12 0v-5" /></>),
  apply: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></>),
  admin: (<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />),
  menu: (<path d="M4 6h16M4 12h16M4 18h16" />),
  close: (<path d="M18 6 6 18M6 6l12 12" />),
  external: (<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />),
};

const Icon = ({ name, className = "h-[18px] w-[18px]" }: { name: keyof typeof ICONS; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden="true">
    {ICONS[name]}
  </svg>
);

/**
 * The frame for a signed-in person's own dashboards: My Profile, My Courses (student) and Teacher Dashboard. Same look as
 * the admin dashboard: a left sidebar (a slide-over drawer under 1024px), a sticky 64px header with the page title and
 * breadcrumb, and the workspace. The menu follows the person's roles; the public header and footer are not shown here.
 */
const PortalShell = ({
  userName,
  isTeacher,
  isAdmin,
  isSuperAdmin,
  activeCourses,
  children,
}: {
  userName: string;
  isTeacher: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  activeCourses: number;
  children: React.ReactNode;
}) => {
  const pathname = usePathname();
  const router = useRouter();
  // The drawer is "open for" one page: moving to another page closes it without any effect needed.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  const drawerOpen = drawerFor === pathname;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { title, crumbs } = describePortalRoute(pathname);
  const sections = buildPortalNav({ isTeacher, isAdmin });

  useEffect(() => {
    document.querySelectorAll('nav[aria-label="Dashboard"] [aria-current="page"]').forEach((el) => el.scrollIntoView({ block: "nearest" }));
  }, [pathname, drawerOpen]);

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

  const renderLeaf = (item: PortalLeaf) => {
    const active = isPortalActive(item, pathname);
    return (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
          active
            ? "bg-primary-green font-semibold text-white-color"
            : item.subtle
              ? "font-medium text-text-grey hover:bg-cream hover:text-primary-green"
              : "font-semibold text-text-dark hover:bg-cream hover:text-primary-green"
        }`}
      >
        <Icon name={item.icon} />
        <span className="truncate">{item.label}</span>
        {item.badge === "activeCourses" && activeCourses > 0 && (
          <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary-gold px-1.5 text-[11px] font-bold leading-5 text-white-color" aria-label={`${activeCourses} active courses`}>
            {activeCourses}
          </span>
        )}
      </Link>
    );
  };

  const renderSection = (section: PortalSection) => (
    <div key={section.label}>
      <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-text-grey">{section.label}</p>
      <ul className="space-y-1">
        {section.items.map((item) => (
          <li key={item.href}>{renderLeaf(item)}</li>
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
    <nav aria-label="Dashboard" className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-black/10 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-green font-heading text-sm font-bold text-white-color">SC</span>
        <div className="leading-tight">
          <p className="font-heading text-base font-bold text-primary-green">ShininChrist</p>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-gold">My Account</p>
        </div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">{sections.map((section) => renderSection(section))}</div>
      <div className="shrink-0 border-t border-black/10 p-3">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream hover:text-primary-green">
          <Icon name="external" />
          Back to website
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-cream">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white-color focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-green">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-black/10 bg-white-color lg:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Dashboard menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setDrawerFor(null)} />
          <aside className="absolute inset-y-0 left-0 w-[min(260px,85vw)] bg-white-color shadow-xl">
            <button type="button" aria-label="Close menu" onClick={() => setDrawerFor(null)} className="absolute right-2 top-3 flex h-10 w-10 items-center justify-center rounded-md text-text-dark hover:bg-cream">
              <Icon name="close" className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-black/10 bg-white-color/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button type="button" onClick={() => setDrawerFor(pathname)} aria-label="Open menu" aria-expanded={drawerOpen} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-primary-green hover:bg-cream lg:hidden">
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

          <a href="/" target="_blank" rel="noopener noreferrer" className="hidden min-h-10 items-center gap-1.5 rounded-lg border border-primary-green/25 px-3 text-sm font-semibold text-primary-green hover:bg-cream sm:inline-flex">
            View Website
            <Icon name="external" className="h-3.5 w-3.5" />
          </a>

          <div className="relative" ref={menuRef}>
            <button type="button" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen} className="flex min-h-10 items-center gap-2 rounded-full border border-primary-gold/40 bg-white-color py-1 pl-1 pr-3 text-left hover:bg-cream">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-green text-xs font-bold uppercase text-white-color">
                {(userName.trim()[0] ?? "M").toUpperCase()}
              </span>
              <span className="hidden max-w-36 leading-tight sm:block">
                <span className="block truncate text-xs font-semibold text-text-dark">{userName}</span>
                <span className="block text-[10px] font-bold uppercase tracking-wide text-primary-gold">
                  {isSuperAdmin ? "Super Admin" : isAdmin ? "Admin" : isTeacher ? "Teacher" : "Member"}
                </span>
              </span>
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 top-12 z-40 w-52 rounded-xl border border-black/10 bg-white-color p-1.5 shadow-lg">
                <Link role="menuitem" href="/account" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream">My Profile</Link>
                {isAdmin && <Link role="menuitem" href="/admin" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream">Admin Portal</Link>}
                <a role="menuitem" href="/" target="_blank" rel="noopener noreferrer" className="flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-text-dark hover:bg-cream sm:hidden">View Website</a>
                <button role="menuitem" type="button" onClick={signOut} className="flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-red-800 hover:bg-red-50">Sign out</button>
              </div>
            )}
          </div>
        </header>

        <main id="portal-main" className="flex-1">
          {/* min-w-0 on grid items lets cards shrink to the screen instead of widening the page around long emails and links. */}
          <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-8 [&_.grid>*]:min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default PortalShell;
