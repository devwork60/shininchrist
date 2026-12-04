import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AcademyCoursesForm from "@/components/pages/admin-page/content/AcademyCoursesForm";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminUser } from "@/lib/auth";
import { getAcademyEditorData } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Academy courses | ShininChrist Admin",
  robots: { index: false },
};

const AdminAcademyPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser();
  if (!admin) notFound();

  // Straight from the database (not the page cache), together with the version the editor sends back when saving.
  const { courses, version, lessonVersions } = await getAcademyEditorData();

  return (
    <div>
      <CardDescSm className="max-w-2xl !text-base !text-text-dark">
        Manage Academy courses, lessons, learning resources, and assignments.
      </CardDescSm>
      <div className="mt-6">
        <AcademyCoursesForm initial={courses} version={version} lessonVersions={lessonVersions} />
      </div>
    </div>
  );
};

export default AdminAcademyPage;
