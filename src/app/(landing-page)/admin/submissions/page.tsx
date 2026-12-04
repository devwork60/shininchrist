import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import SubmissionsList from "@/components/pages/admin-page/SubmissionsList";
import { getAdminUser } from "@/lib/auth";
import { listSubmissions } from "@/lib/forms";

export const metadata: Metadata = {
  title: "Form Submissions | ShininChrist Admin",
  robots: { index: false },
};

export default async function AdminSubmissionsPage() {
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const rows = await listSubmissions();

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Review incoming forms from across the website, including Invite Mercy speaking requests,
          Volunteer and Skills applications, Prayer commitments, Field Mission registrations,
          Partnership inquiries, and In-Kind or Property donation proposals.
        </CardDescSm>

        <div className="mt-8">
          <SubmissionsList initialRows={rows} />
        </div>
      </div>
  );
}
