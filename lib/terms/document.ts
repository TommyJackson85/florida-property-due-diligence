/**
 * Draft product terms for attorney review.
 * Not legal advice. Placeholders stay bracketed until counsel and the operator fill them.
 */

import {
  CENSUS_NOTICE,
  NFHL_SOURCE_LINE,
  OPENFEMA_NOTICE,
} from "@/lib/report/attribution";

export const TERMS_VERSION = "draft-2026-12-19";
export const TERMS_DRAFT_HEADING = "DRAFT: pending counsel review";
export const TERMS_PATH = "/terms";
export const TERMS_EFFECTIVE_DATE = "[EFFECTIVE DATE]";

export const TERMS_PLACEHOLDERS = {
  companyName: "[COMPANY NAME]",
  companyAddress: "[COMPANY ADDRESS]",
  governingVenue: "[GOVERNING VENUE]",
  contact: "[CONTACT]",
  privacySummaryUrl: "[PRIVACY SUMMARY URL]",
} as const;

export type TermsSection = {
  id: string;
  title: string;
  paragraphs: string[];
};

export const TERMS_SECTIONS: readonly TermsSection[] = [
  {
    id: "service",
    title: "1. What the service is",
    paragraphs: [
      `${TERMS_PLACEHOLDERS.companyName} provides an informational screening of public data for Florida property. The screening reports public-record findings, a screening outcome label, and a document-request checklist.`,
      "The service is not legal, financial, insurance, engineering, inspection, or flood-determination advice. It is not a substitute for professional review.",
    ],
  },
  {
    id: "no-guarantee",
    title: "2. No guarantee",
    paragraphs: [
      "Data is provided as-is. It may be incomplete, stale, or wrong.",
      "A finding marked not found or unknown is not a finding that the property is safe.",
      "Milestone inspection dates shown by the service are estimates. They are not a determination that an inspection is due or has been performed.",
    ],
  },
  {
    id: "sources",
    title: "3. Third-party sources",
    paragraphs: [
      "The service uses governmental and other third-party data. FEMA, FDEM, the Census Bureau, DBPR, and the State of Florida do not endorse this service.",
      OPENFEMA_NOTICE,
      CENSUS_NOTICE,
      `${NFHL_SOURCE_LINE}. The NFHL effective date is the FIRM panel date when a flood result returns it; otherwise unknown.`,
      "Other required source attributions are displayed with the data they cover. Attribution text does not imply endorsement.",
    ],
  },
  {
    id: "safety",
    title: "4. No reliance for safety",
    paragraphs: [
      "The service is not an evacuation tool and not an emergency tool. Do not rely on it for safety, evacuation, or emergency decisions.",
    ],
  },
  {
    id: "liability",
    title: "5. Warranties, liability, indemnity, and governing law",
    paragraphs: [
      "To the extent allowed by law, the service is provided without warranties of any kind, including merchantability, fitness for a particular purpose, and non-infringement.",
      `To the extent allowed by law, ${TERMS_PLACEHOLDERS.companyName} is not liable for indirect, incidental, special, consequential, or punitive damages, or for decisions made in reliance on the screening.`,
      `You agree to indemnify ${TERMS_PLACEHOLDERS.companyName} against claims arising from your use of the service, your documents, or your violation of these draft terms, except to the extent caused by ${TERMS_PLACEHOLDERS.companyName}.`,
      `These draft terms are governed by Florida law. Venue is ${TERMS_PLACEHOLDERS.governingVenue}.`,
    ],
  },
  {
    id: "acceptable-use",
    title: "6. Acceptable use",
    paragraphs: [
      "You may not scrape the service, resell outputs, or redistribute outputs.",
      "You may not use the service to bypass the terms of any upstream source.",
    ],
  },
  {
    id: "documents",
    title: "7. Your documents",
    paragraphs: [
      "This version of the service does not provide a document-upload feature.",
      "Draft policy for counsel review: users upload their own documents; any AI extraction is limited to values from those documents; the user is responsible for having the right to upload.",
    ],
  },
  {
    id: "privacy",
    title: "8. Privacy and data handling",
    paragraphs: [
      `Privacy summary: ${TERMS_PLACEHOLDERS.privacySummaryUrl}.`,
      "Data-handling placeholder: [DATA HANDLING SECTION]. Acceptance records, if stored, include a session id, terms version, timestamp, and an IP hash when a server pepper is configured. Raw IP addresses are not written to the acceptance record.",
    ],
  },
  {
    id: "changes",
    title: "9. Changes and effective date",
    paragraphs: [
      `Draft version ${TERMS_VERSION}. Effective date: ${TERMS_EFFECTIVE_DATE}.`,
      "If the terms version changes, use of the screening stays blocked until the current version is accepted again.",
      `Contact: ${TERMS_PLACEHOLDERS.contact}. Address: ${TERMS_PLACEHOLDERS.companyAddress}.`,
    ],
  },
];
