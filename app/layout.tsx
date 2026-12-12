import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Florida Property Due Diligence — Flood Zone Check",
  description:
    "Informational flood zone check for Florida properties using FEMA National Flood Hazard Layer data.",
};

const DISCLAIMER =
  "Informational only, not legal, financial or insurance advice. Uses FEMA National Flood Hazard Layer and Florida DOR statewide cadastral data; not endorsed by FEMA or the Florida Department of Revenue. Verify with a licensed professional.";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${dmSans.variable} ${fraunces.variable} font-sans antialiased`}
      >
        <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 py-10 sm:px-8">
          <main className="flex-1">{children}</main>
          <footer className="mt-12 border-t border-border pt-5 text-center text-xs leading-relaxed text-muted">
            {DISCLAIMER}
          </footer>
        </div>
      </body>
    </html>
  );
}
