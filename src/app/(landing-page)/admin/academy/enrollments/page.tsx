import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import EnrollmentsReview from "@/components/pages/admin-page/EnrollmentsReview";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getAdminEnrollments } from "@/lib/academy-enrollments-admin";
import { getAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Course enrollments | ShininChrist Admin",
  robots: { index: false },
};

const EnrollmentsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const enrollments = await getAdminEnrollments();

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Course enrollments
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Admin", href: "/admin/members" },
              { label: "Academy", href: "/admin/academy" },
              { label: "Enrollments", href: "/admin/academy/enrollments" },
            ]}
          />
        </div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Active members ask to join a course here. Approve a request to enroll them, or reject it with a note they can read.
          You can also remove an enrolled member: their attendance and progress history is kept.
        </CardDescSm>
        <div className="mt-8">
          <EnrollmentsReview initial={enrollments} />
        </div>
      </div>
    </main>
  );
};

export default EnrollmentsPage;
