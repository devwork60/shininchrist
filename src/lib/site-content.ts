import { unstable_cache } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { NAV_ITEMS, type NavChild, type NavItem } from "@/constant/navData";
import { readAcademyCourses, readAcademyEditorState, saveAcademyCourses } from "@/lib/academy-courses";
import { prisma } from "@/lib/prisma";
import {
  CONTENT_KEYS,
  DEFAULTS,
  sanitize,
  type AcademyCourse,
  type ContentKey,
  type DailyEntry,
  type DailyTodayContent,
  type FooterContent,
  type HeaderItem,
  type InviteContent,
} from "@/lib/site-content-schema";

export const CONTENT_TAG = "site-content";

/**
 * Saved text for one section, cached so the public pages stay fast (and static). The cache is refreshed when an
 * admin saves, and at most every 5 minutes anyway. If the database cannot be reached, the defaults are used.
 */
const load = unstable_cache(
  async (key: string) => {
    try {
      const row = await prisma.site_content.findUnique({ where: { key } });
      return row ? { value: row.value } : null;
    } catch {
      return null;
    }
  },
  ["site-content"],
  { tags: [CONTENT_TAG], revalidate: 300 },
);

/** Saved value re-checked with the same rules as saving; anything invalid falls back to the defaults. */
const read = async <T>(key: ContentKey, fallback: T): Promise<T> => {
  const saved = await load(key);
  if (!saved) return fallback;
  try {
    return sanitize(key, key === "header" ? { items: saved.value } : saved.value) as T;
  } catch {
    return fallback;
  }
};

export const getInviteContent = () =>
  read<InviteContent>("invite_mercy", DEFAULTS.invite_mercy);

export const getFooterContent = () =>
  read<FooterContent>("footer", DEFAULTS.footer);

export const getHeaderItems = () => read<HeaderItem[]>("header", DEFAULTS.header);

export const getHomeHeroContent = () =>
  read<typeof DEFAULTS.home_hero>("home_hero", DEFAULTS.home_hero);

export const getFaqItems = () =>
  read<typeof DEFAULTS.faqs>("faqs", DEFAULTS.faqs);

/** The Daily Today page: the activities (in order), the verse and the watch / listen options. */
export const getDailyToday = () =>
  read<DailyTodayContent>("daily_today", DEFAULTS.daily_today);

/**
 * The dated Daily entries. `saved` is false until an admin saves a list, so the sample entries keep showing
 * (as they always have) until real ones are added.
 */
export const getDailyEntries = async (): Promise<{
  entries: DailyEntry[];
  saved: boolean;
}> => {
  const saved = await load("daily_entries");
  const entries = await read<DailyEntry[]>("daily_entries", DEFAULTS.daily_entries);
  return { entries, saved: Boolean(saved) && entries !== DEFAULTS.daily_entries };
};

export const ACADEMY_TAG = "academy-courses";

/** Courses and lessons from their own tables, cached like the other content (5 minutes, or until an admin saves). */
const loadAcademy = unstable_cache(
  async () => {
    try {
      const courses = await readAcademyCourses();
      return courses ? { value: courses } : null;
    } catch {
      return null;
    }
  },
  ["academy-courses"],
  { tags: [CONTENT_TAG, ACADEMY_TAG], revalidate: 300 },
);

/**
 * The Academy courses with their lessons, resources and assignments (the guide's subjects until an admin saves).
 * Read from the academy_courses / academy_lessons tables; the shape is the same as when it came from site_content.
 */
export const getAcademyCourses = async (): Promise<AcademyCourse[]> => {
  const saved = await loadAcademy();
  if (!saved) return DEFAULTS.academy_courses;
  try {
    return sanitize("academy_courses", saved.value) as AcademyCourse[];
  } catch {
    return DEFAULTS.academy_courses;
  }
};

/** The menu with the saved labels and links, keeping each dropdown row's icon and description from the design. */
export const getNavItems = async (): Promise<NavItem[]> => {
  const saved = await getHeaderItems();
  if (saved === DEFAULTS.header) return NAV_ITEMS;
  const designRows: NavChild[] = NAV_ITEMS.flatMap((item) => item.children ?? []);
  return saved.map((item) => ({
    label: item.label,
    href: item.href,
    children: item.children.length
      ? item.children.map((child) => ({
          ...(designRows.find((row) => row.href === child.href) ?? {}),
          label: child.label,
          href: child.href,
        }))
      : undefined,
  }));
};

/** What the admin editor shows: the current saved content, or the defaults. */
export const getEditorContent = async () => ({
  invite_mercy: await getInviteContent(),
  footer: await getFooterContent(),
  header: await getHeaderItems(),
  home_hero: await getHomeHeroContent(),
  faqs: await getFaqItems(),
  daily_today: await getDailyToday(),
  daily_entries: (await getDailyEntries()).entries,
});

/**
 * What the admin Academy editor shows: read straight from the database (not the 5-minute page cache), with the version
 * token the editor sends back on save and each lesson's content version.
 */
export const getAcademyEditorData = async () => {
  try {
    const state = await readAcademyEditorState();
    const courses = state.courses
      ? (sanitize("academy_courses", state.courses) as AcademyCourse[])
      : DEFAULTS.academy_courses;
    return { courses, version: state.version, lessonVersions: state.lessonVersions };
  } catch {
    return { courses: DEFAULTS.academy_courses, version: "", lessonVersions: {} as Record<string, number> };
  }
};

/** Validates and saves one section. Admin only (callers check getAdminUser first). */
export const saveSiteContent = async (
  adminId: string,
  key: unknown,
  input: unknown,
) => {
  if (!(CONTENT_KEYS as readonly string[]).includes(String(key)))
    throw new Error("Unknown section");
  const section = key as ContentKey;
  const clean = sanitize(section, input);
  if (section === "academy_courses") {
    // Courses and lessons are saved to their own tables. The old site_content row is deliberately left untouched
    // as a snapshot (from the backfill) so the change can be rolled back.
    const courses = clean as AcademyCourse[];
    // The editor sends back the version it loaded; a save is refused if the database has changed since (see academy-courses.ts).
    const expected = (input as { version?: unknown } | null)?.version;
    const { version, lessonVersions } = await saveAcademyCourses(adminId, courses, typeof expected === "string" ? expected : undefined);
    await prisma.audit_log.create({
      data: {
        actor_id: adminId,
        action: "content.save",
        target: section,
        details: {
          store: "academy tables",
          courses: courses.length,
          lessons: courses.reduce((total, course) => total + course.lessons.length, 0),
        },
      },
    });
    return { version, lessonVersions };
  }
  const value = clean as unknown as Prisma.InputJsonValue;
  await prisma.site_content.upsert({
    where: { key: section },
    create: { key: section, value, updated_by: adminId },
    update: { value, updated_by: adminId, updated_at: new Date() },
  });
  await prisma.audit_log.create({
    data: { actor_id: adminId, action: "content.save", target: section },
  });
};
