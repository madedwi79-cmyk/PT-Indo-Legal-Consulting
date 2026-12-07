import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kantor AI | PT Indo Legal Consulting",
  description: "Ruang kerja Direktur, Alice, dan tim PT Indo Legal Consulting.",
  icons: {
    icon: "/office/favicon.svg",
    shortcut: "/office/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
