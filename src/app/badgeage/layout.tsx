import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Badgeage",
  manifest: "/manifest-badgeage.webmanifest",
  appleWebApp: { capable: true, title: "Badgeage", statusBarStyle: "black-translucent" },
  icons: { apple: "/icones/badgeage-180.png" },
};
export const viewport: Viewport = { themeColor: "#10523b", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function LayoutBadgeage({ children }: { children: React.ReactNode }) {
  return children;
}
