import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import AllOrdersTable from "@/components/pages/admin-page/AllOrdersTable";
import { getAdminUser } from "@/lib/auth";
import { listAllUniformOrders } from "@/lib/members-admin";

export const metadata: Metadata = {
  title: "Uniform Orders | ShininChrist Admin",
  robots: { index: false },
};

export default async function AdminOrdersPage() {
  const admin = await getAdminUser().catch(() => null);
  if (!admin) notFound();

  const orders = await listAllUniformOrders();

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          Track and fulfill all membership uniform requests across all members.
          Move paid orders through packing, shipping, and delivery fulfillment stages.
        </CardDescSm>

        <div className="mt-8">
          <AllOrdersTable initialOrders={orders} />
        </div>
      </div>
  );
}
