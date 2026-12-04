import { notFound } from "next/navigation";
import AdminSessionsTable from "@/components/pages/admin-page/AdminSessionsTable";
import CardDescSm from "@/components/pages/typography/CardDescSm";
import { getAdminUser } from "@/lib/auth";
import { listUserSessions } from "@/lib/sessions";

const AdminSessionsPage = async () => {
  // The proxy only checks "signed in". The admin role is checked here, on the server.
  const admin = await getAdminUser();
  if (!admin) notFound();

  const format = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const rows = (await listUserSessions()).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    roles: row.roles,
    sessions: row.sessions,
    lastActive: row.lastActive ? format.format(row.lastActive) : "Never",
  }));

  return (
    <div>
        <CardDescSm className="mt-3 max-w-2xl !text-base !text-text-dark">
          See who is signed in and end every session for a user if their account
          may be at risk.
        </CardDescSm>
        <div className="mt-6">
          <AdminSessionsTable initialRows={rows} />
        </div>
      </div>
  );
};

export default AdminSessionsPage;
