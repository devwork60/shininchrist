import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DailyEditor from "@/components/pages/admin-page/content/DailyEditor";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminUser } from "@/lib/auth";
import { getDailyEntries, getDailyToday } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Daily content | ShininChrist Admin",
  robots: { index: false },
};

const AdminDailyPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser();
  if (!admin) notFound();

  const [today, { entries }] = await Promise.all([getDailyToday(), getDailyEntries()]);

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Change what appears on ShininChrist Daily: the activities and their order, the
          watch and listen buttons, and the dated devotionals, reflections and assignments
          members read. Changes appear on the public site as soon as you save.
        </CardDescSm>
        <div className="mt-6">
          <DailyEditor today={today} entries={entries} />
        </div>
      </div>
  );
};

export default AdminDailyPage;
