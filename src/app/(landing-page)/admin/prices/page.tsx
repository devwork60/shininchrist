import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PriceTable from "@/components/pages/admin-page/PriceTable";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { COUNTRIES } from "@/constant/countries";
import { getAdminUser } from "@/lib/auth";
import { listUniformPrices } from "@/lib/members-admin";

export const metadata: Metadata = {
  title: "Uniform prices | ShininChrist Admin",
  robots: { index: false },
};

const AdminPricesPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser();
  if (!admin) notFound();

  const saved = await listUniformPrices();
  const rows = Object.entries(COUNTRIES).map(([name, code]) => ({
    name,
    code,
    price: saved.find((price) => price.countryCode === code) ?? null,
  }));

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Set the uniform price and delivery fee for each country. Applicants
          see the price for their own country when they pay, and the server
          always uses the price saved here. A country with no price cannot pay
          online yet. Paystack can charge in NGN or USD.
        </CardDescSm>
        <div className="mt-6">
          <PriceTable rows={rows} />
        </div>
      </div>
  );
};

export default AdminPricesPage;
