import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import TeacherApplicationsReview from "@/components/pages/admin-page/TeacherApplicationsReview";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getAdminUser } from "@/lib/auth";
import { listTeacherApplications } from "@/lib/teacher-applications-admin";

export const metadata: Metadata = {
  title: "Teacher applications | ShininChrist Admin",
  robots: { index: false },
};

const TeacherApplicationsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const applications = await listTeacherApplications();

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Teacher applications
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Admin", href: "/admin/members" },
              { label: "Academy", href: "/admin/academy" },
              { label: "Teacher applications", href: "/admin/academy/teacher-applications" },
            ]}
          />
        </div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Read each application, open the CV and cover letter, then approve or decline. Approving gives the person the
          teacher role. Declining does not. The applicant is emailed either way.
        </CardDescSm>
        <div className="mt-8">
          <TeacherApplicationsReview initial={applications} />
        </div>
      </div>
    </main>
  );
};

export default TeacherApplicationsPage;
