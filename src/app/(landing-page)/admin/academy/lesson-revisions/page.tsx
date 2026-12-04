import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LessonRevisionsReview from "@/components/pages/admin-page/LessonRevisionsReview";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminLessonRevisions } from "@/lib/academy-lesson-reviews";
import { getAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Lesson submissions | ShininChrist Admin",
  robots: { index: false },
};

const LessonRevisionsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const revisions = await getAdminLessonRevisions(admin.id);

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Teachers send new lessons and edits here. Nothing is published until you approve it. Compare the proposal with the
          published lesson, then approve it or reject it with a note the teacher can read.
        </CardDescSm>
        <div className="mt-8">
          <LessonRevisionsReview initial={revisions} />
        </div>
      </div>
  );
};

export default LessonRevisionsPage;
