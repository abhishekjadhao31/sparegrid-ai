import { Workspace } from "@/components/workspace";
import type { Props as Query } from "@/components/operations";
export const metadata = {
  title: "Supply overview",
  robots: { index: false, follow: false },
};
export default function Page(props: Query) {
  return <Workspace {...props} supplier />;
}
