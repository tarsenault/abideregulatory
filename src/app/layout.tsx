import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "Abide — Alberta closure-liability intelligence",
  description:
    "Abide reconciles your well inventory against the AER's public records, models closure liability under Directive 011, and answers regulatory questions with the source cited.",
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#f3f3f0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={`bg-paper ${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
