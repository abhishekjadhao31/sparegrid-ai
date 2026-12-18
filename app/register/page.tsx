import { Account, type Query } from "@/components/account";
export const metadata = {
  title: "Create account",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: Query) {
  return <Account signup message={(await searchParams).message} />;
}
