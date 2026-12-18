import "./globals.css";
export const metadata = {
  applicationName: "SpareGrid AI",
  title: {
    default: "SpareGrid AI | Industrial spare parts recovery",
    template: "%s | SpareGrid AI",
  },
  description:
    "Find nearby spare parts, coordinate supply and track machine recovery.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
