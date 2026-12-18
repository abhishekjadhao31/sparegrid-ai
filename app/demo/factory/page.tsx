import { Dashboard } from "@/components/dashboard";
import { Finder } from "@/components/finder";
export const metadata = {
  title: "Sample factory",
  robots: { index: false, follow: false },
};
export default function Factory() {
  return (
    <Dashboard>
      <Finder />
    </Dashboard>
  );
}
