import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BankAccountForm from "@/components/pages/admin-page/BankAccountForm";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminUser } from "@/lib/auth";
import { listBankAccounts } from "@/lib/payments/bank-accounts";

export const metadata: Metadata = {
  title: "Bank accounts | ShininChrist Admin",
  robots: { index: false },
};

const AdminBankAccountsPage = async () => {
  const admin = await getAdminUser();
  if (!admin) notFound();

  const accounts = await listBankAccounts();

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          These are the account details people see when they choose bank
          transfer. Customers see the account that matches the currency of
          their uniform price. Bank transfer stays unavailable for a currency
          until you save an account for it.
        </CardDescSm>
        <div className="mt-6">
          <BankAccountForm accounts={accounts} />
        </div>
      </div>
  );
};

export default AdminBankAccountsPage;
