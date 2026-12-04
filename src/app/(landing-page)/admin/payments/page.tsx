import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PaymentReviewList from "@/components/pages/admin-page/PaymentReviewList";
import PaymentsLedger from "@/components/pages/admin-page/PaymentsLedger";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminUser } from "@/lib/auth";
import { listLedger } from "@/lib/payments/ledger";
import { listManualPayments } from "@/lib/payments/manual-review";

export const metadata: Metadata = {
  title: "Payments | ShininChrist Admin",
  robots: { index: false },
};

const AdminPaymentsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser();
  if (!admin) notFound();

  const [rows, ledger] = await Promise.all([listManualPayments(), listLedger()]);

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Check each bank-transfer receipt against your bank, then approve or
          reject it. Approving marks the uniform order as paid. Receipt links
          expire after 10 minutes. Card payments, donations and Library contributions are confirmed
          automatically by Paystack and listed in the table below.
        </CardDescSm>
        <div className="mt-6">
          <PaymentReviewList rows={rows} />
        </div>
        <div className="mt-10">
          <PaymentsLedger rows={ledger} />
        </div>
      </div>
  );
};

export default AdminPaymentsPage;
