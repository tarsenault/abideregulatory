import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abide — Alberta closure-liability intelligence",
  description:
    "Abide reconciles your well inventory against the AER's public records, models closure liability under Directive 011, and answers regulatory questions with the source cited.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,400..500&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
