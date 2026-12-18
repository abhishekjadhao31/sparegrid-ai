import { Operations, type Props } from "@/components/operations";
export const metadata = {
  title: "Supplier workspace",
  robots: { index: false, follow: false },
};
export default function Page(props: Props) {
  return <Operations {...props} supplier />;
}
