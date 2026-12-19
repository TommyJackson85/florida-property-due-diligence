import type { Metadata } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import Link from "next/link";
import { AttributionNotices } from "@/app/components/AttributionNotices";
import { SITE_ATTRIBUTION_NOTICES } from "@/lib/report/attribution";
import { TERMS_PATH } from "@/lib/terms/document";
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
    "Florida condo due-diligence screening: public-records findings with a screening outcome label and a document-request checklist. Informational only — not legal, financial, or insurance advice. Legacy GIS property check remains available.",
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
          <footer className="mt-12 border-t border-border pt-5 text-center text-xs leading-relaxed text-muted print:mt-6">
            <p>{DISCLAIMER}</p>
            <p className="mt-2 print:hidden">
              <Link
                href={TERMS_PATH}
                className="font-medium text-accent underline-offset-2 hover:underline"
              >
                Draft terms
              </Link>
            </p>
            <AttributionNotices
              notices={SITE_ATTRIBUTION_NOTICES}
              className="mt-3 space-y-1 text-xs leading-relaxed text-muted"
            />
          </footer>
        </div>
      </body>
    </html>
  );
}
