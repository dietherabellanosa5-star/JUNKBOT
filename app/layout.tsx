import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JunkBot — Gaming Content Marketplace",
  description: "Discover community-made gaming resources, browse creator collections, and explore supported content in JunkBot.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
