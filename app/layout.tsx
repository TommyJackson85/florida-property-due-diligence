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
  title: "Florida Property Due Diligence — Condo Screening",
  description:
    "Florida condo due-diligence screening: public-records findings with continue / hold / pass outcome and a document-request checklist. Informational only — not legal, financial, or insurance advice. Legacy GIS property check remains available.",
};

const DISCLAIMER =
    "Informational only, not legal, financial or insurance advice. Uses FEMA NFHL, Florida DOR cadastral, FDEM Know Your Zone and storm surge zones, FBC/ASCE 7-22 wind contours, FDEP cleanup/brownfield, CCCL, FLUCCS land-use, FL-SOLARIS conservation / state lands, Outstanding Florida Waters, Environmental Resource Permit, STCM storage-tank, CHAZ hazardous-waste, Institutional Controls Registry, Impaired Waters, Underground Injection Control, WAFR wastewater / NPDES stormwater, Public Water Supply (PWS / LSLI), Aquatic Preserves / public beach access, septic-system inventory, Statewide BMAP / alternative restoration plan, Mitigation Banks, Numeric Nutrient Criteria (NNC), Aquifer DRASTIC, Air Resource Management (ARMS) / current air-quality data, and Clean Marinas / Clean Vessel Act pumpouts, Florida Geological Survey subsidence / sinkhole-type data, USFWS National Wetlands Inventory, and NOAA sea level rise screening data; not endorsed by FEMA, FDOR, FDEM, the Florida Building Commission, FDEP, FGS, USFWS, or NOAA. Verify with a licensed professional.";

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
        <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 py-10 sm:px-8 print:max-w-none print:px-0 print:py-0">
          <main className="flex-1">{children}</main>
          <footer className="mt-12 border-t border-border pt-5 text-center text-xs leading-relaxed text-muted print-hide">
            {DISCLAIMER}
          </footer>
        </div>
      </body>
    </html>
  );
}
