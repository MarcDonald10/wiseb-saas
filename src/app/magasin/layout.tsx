import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Magasin",
  manifest: "/manifest-magasin.webmanifest",
  appleWebApp: { capable: true, title: "Magasin", statusBarStyle: "black-translucent" },
  icons: { apple: "/icones/magasin-180.png" },
};
export const viewport: Viewport = { themeColor: "#0a2019", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function LayoutMagasin({ children }: { children: React.ReactNode }) {
  return children;
}
