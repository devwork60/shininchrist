import dynamic from "next/dynamic";
import SimpleHero from "@/components/common-components/SimpleHero";
import TeacherApplicationForm from "@/components/pages/academy/TeacherApplicationForm";
import PublicTeachers from "@/components/pages/teachers-page/PublicTeachers";
import { TEACHERS_HERO, TEACHERS_QUOTE } from "@/constant/teachersData";

// Below the fold — loaded as separate chunks
const TeachersIntroSection = dynamic(
  () => import("@/components/pages/teachers-page/TeachersIntroSection"),
);
const QuoteBand = dynamic(
  () => import("@/components/common-components/QuoteBand"),
);

// Public teacher profiles come from the database; refresh at most every 5 minutes.
export const revalidate = 300;

const TeachersPage = () => (
  <main className="flex-1">
    <SimpleHero {...TEACHERS_HERO} />
    <TeachersIntroSection />
    <PublicTeachers />
    <TeacherApplicationForm />
    <QuoteBand {...TEACHERS_QUOTE} />
  </main>
);

export default TeachersPage;
