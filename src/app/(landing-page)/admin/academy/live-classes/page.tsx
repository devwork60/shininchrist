import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/common-components/Breadcrumb";
import LiveClassesManager from "@/components/pages/admin-page/LiveClassesManager";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import MainHeading from "@/components/pages/typography/MainHeading";
import { getAdminLiveClasses, getLiveClassCourseOptions } from "@/lib/academy-live-classes";
import { getAdminUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Live classes | ShininChrist Admin",
  robots: { index: false },
};

const LiveClassesPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const [liveClasses, courses] = await Promise.all([getAdminLiveClasses(), getLiveClassCourseOptions()]);

  return (
    <main className="flex-1 bg-cream py-10 lg:py-14">
      <div className="wrapper">
        <MainHeading as="h1" className="!text-primary-green lg:!leading-tight">
          Live classes
        </MainHeading>
        <div className="mt-2">
          <Breadcrumb
            items={[
              { label: "Admin", href: "/admin/members" },
              { label: "Academy", href: "/admin/academy" },
              { label: "Live classes", href: "/admin/academy/live-classes" },
            ]}
          />
        </div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Schedule live sessions held on an outside meeting service. The link is shown only to the course&apos;s assigned
          teachers and to learners with an approved enrollment and an active membership.
        </CardDescSm>
        <div className="mt-8">
          <LiveClassesManager initial={liveClasses} courses={courses} />
        </div>
      </div>
    </main>
  );
};

export default LiveClassesPage;
