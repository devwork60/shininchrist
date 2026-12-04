import DashboardNotFound from "@/components/common-components/DashboardNotFound";

export default function MyCoursesNotFound() {
  return (
    <DashboardNotFound
      backHref="/academy/my-courses"
      backLabel="Back to My Courses"
      extra={{ href: "/academy/courses", label: "Browse courses" }}
    />
  );
}
