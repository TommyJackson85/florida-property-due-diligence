/**
 * Machine-readable compliance inventory for counsel / operator tooling.
 * Technical snapshot only — not legal advice or clearance.
 */

import { buildComplianceNotes } from "./compliance-notes";
import { RUNTIME_DEPENDENCY_LICENCES } from "./dependency-licences";
import { COMPLIANCE_OPEN_ITEMS } from "./open-items";
import {
  SOURCE_REGISTER,
  sourceRegisterPriorityReview,
} from "./source-register";
import { TERMS_DRAFT_HEADING, TERMS_PATH, TERMS_VERSION } from "@/lib/terms/document";

export type ComplianceInventoryPayload = {
  disclaimer: string;
  generatedAt: string;
  openItems: typeof COMPLIANCE_OPEN_ITEMS;
  prioritySources: ReturnType<typeof sourceRegisterPriorityReview>;
  sourceRegister: typeof SOURCE_REGISTER;
  sourceRegisterCount: number;
  runtimeDependencies: typeof RUNTIME_DEPENDENCY_LICENCES;
  complianceNotes: string[];
  uiPath: "/compliance";
  terms: {
    version: string;
    path: string;
    draftHeading: string;
  };
};

export function buildComplianceInventoryPayload(
  generatedAt: string = new Date().toISOString(),
): ComplianceInventoryPayload {
  return {
    disclaimer:
      "Technical inventory only — not legal advice. commercialUse and terms remain unknown until counsel verifies.",
    generatedAt,
    openItems: COMPLIANCE_OPEN_ITEMS,
    prioritySources: sourceRegisterPriorityReview(),
    sourceRegister: SOURCE_REGISTER,
    sourceRegisterCount: SOURCE_REGISTER.length,
    runtimeDependencies: RUNTIME_DEPENDENCY_LICENCES,
    complianceNotes: buildComplianceNotes().map((n) => n.detail),
    uiPath: "/compliance",
    terms: {
      version: TERMS_VERSION,
      path: TERMS_PATH,
      draftHeading: TERMS_DRAFT_HEADING,
    },
  };
}
