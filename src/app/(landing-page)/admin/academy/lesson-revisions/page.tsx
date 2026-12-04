import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import LessonRevisionsReview from "@/components/pages/admin-page/LessonRevisionsReview";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import MainHeading from "@/components/pages/typography/MainHeading";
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
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Lesson submissions
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Admin", href: "/admin/members" },
              { label: "Academy", href: "/admin/academy" },
              { label: "Lesson submissions", href: "/admin/academy/lesson-revisions" },
            ]}
          />
        </div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Teachers send new lessons and edits here. Nothing is published until you approve it. Compare the proposal with the
          published lesson, then approve it or reject it with a note the teacher can read.
        </CardDescSm>
        <div className="mt-8">
          <LessonRevisionsReview initial={revisions} />
        </div>
      </div>
    </main>
  );
};

export default LessonRevisionsPage;
