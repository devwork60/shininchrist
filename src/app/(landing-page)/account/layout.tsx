import type { Metadata } from "next";
import PortalLayout from "@/components/pages/portal/PortalLayout";

export const metadata: Metadata = {
  title: "My Account | ShininChrist",
  robots: { index: false },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <PortalLayout>{children}</PortalLayout>;
}
