import DashboardNotFound from "@/components/common-components/DashboardNotFound";

export default function TeacherNotFound() {
  return (
    <DashboardNotFound
      backHref="/account"
      backLabel="Go to My Profile"
      extra={{ href: "/academy/teachers#apply", label: "Apply to teach" }}
    />
  );
}
