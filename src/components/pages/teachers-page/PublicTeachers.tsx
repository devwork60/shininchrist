import { prisma } from "@/lib/prisma";

/**
 * Teachers who agreed to be shown publicly (academy_teacher_profiles.is_public, which the database only allows with a
 * recorded consent). Only display fields are read: no email, contact details or application data. Renders nothing at
 * all when there are no public profiles (or the database cannot be reached), so the page stays clean.
 */
const PublicTeachers = async () => {
  let teachers: { user_id: string; display_name: string; headline: string; bio: string }[] = [];
  try {
    teachers = await prisma.academy_teacher_profiles.findMany({
      where: { is_public: true, public_consent_at: { not: null } },
      orderBy: { display_name: "asc" },
      select: { user_id: true, display_name: true, headline: true, bio: true },
      take: 60,
    });
  } catch {
    return null;
  }
  if (teachers.length === 0) return null;

  return (
    <section aria-label="Our teachers" className="bg-cream pb-10 lg:pb-14">
      <div className="wrapper-narrow">
        <ul className="grid gap-4 sm:grid-cols-2">
          {teachers.map((t) => (
            <li key={t.user_id} className="rounded-xl border border-primary-green/10 bg-white-color p-5">
              <p className="font-heading text-lg font-semibold text-card-heading">{t.display_name}</p>
              {t.headline && <p className="text-sm text-text-grey">{t.headline}</p>}
              {t.bio && <p className="mt-2 whitespace-pre-line text-sm text-text-dark">{t.bio}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default PublicTeachers;
