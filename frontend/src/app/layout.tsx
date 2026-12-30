import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meridian | Investor Relations & Compliance",
  description:
    "Institutional document database, DDQ drafting, deterministic deal performance math, investor inquiries, and SEC Marketing Rule compliance checks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#FAF9F6] text-[#141413]">
        {children}
      </body>
    </html>
  );
}
