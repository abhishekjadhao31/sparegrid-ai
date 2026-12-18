import { Account, type Query } from "@/components/account";
export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: Query) {
  return <Account message={(await searchParams).message} />;
}
