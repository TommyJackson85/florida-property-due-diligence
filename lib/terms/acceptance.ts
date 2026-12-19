/**
 * Server-recorded terms acceptance.
 * This app has no database. Records are written to a local gitignored file.
 * Not a legal signature and not legal advice.
 */

import { createHmac, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { TERMS_VERSION } from "@/lib/terms/document";

export const TERMS_SESSION_COOKIE = "fpdd_terms_session";

export type TermsAcceptanceRecord = {
  sessionId: string;
  termsVersion: string;
  acceptedAt: string;
  ipHash: string | null;
};

type StoreFile = {
  records: TermsAcceptanceRecord[];
};

export function acceptanceStorePath(): string {
  const fromEnv = process.env.TERMS_ACCEPTANCE_STORE?.trim();
  if (fromEnv) return fromEnv;
  return path.join(process.cwd(), "data", "terms", "acceptances.json");
}

function readStore(): StoreFile {
  try {
    const raw = readFileSync(acceptanceStorePath(), "utf8");
    const parsed = JSON.parse(raw) as StoreFile;
    if (!Array.isArray(parsed.records)) return { records: [] };
    return parsed;
  } catch {
    return { records: [] };
  }
}

function writeStore(store: StoreFile): void {
  const filePath = acceptanceStorePath();
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(store, null, 2)}\n`, "utf8");
}

export function hashClientIp(ip: string | null): string | null {
  const pepper = process.env.TERMS_ACCEPTANCE_PEPPER?.trim();
  if (!pepper || !ip) return null;
  return createHmac("sha256", pepper).update(ip).digest("hex");
}

export function newSessionId(): string {
  return randomUUID();
}

export function recordTermsAcceptance(input: {
  sessionId: string;
  termsVersion?: string;
  ipHash?: string | null;
  acceptedAt?: string;
}): TermsAcceptanceRecord {
  const record: TermsAcceptanceRecord = {
    sessionId: input.sessionId,
    termsVersion: input.termsVersion ?? TERMS_VERSION,
    acceptedAt: input.acceptedAt ?? new Date().toISOString(),
    ipHash: input.ipHash ?? null,
  };
  const store = readStore();
  const next = store.records.filter(
    (item) =>
      !(
        item.sessionId === record.sessionId &&
        item.termsVersion === record.termsVersion
      ),
  );
  next.push(record);
  writeStore({ records: next });
  return record;
}

export function findAcceptance(
  sessionId: string | null | undefined,
  termsVersion: string = TERMS_VERSION,
): TermsAcceptanceRecord | null {
  if (!sessionId) return null;
  const store = readStore();
  return (
    store.records.find(
      (item) =>
        item.sessionId === sessionId && item.termsVersion === termsVersion,
    ) ?? null
  );
}

export function hasAcceptedCurrentTerms(
  sessionId: string | null | undefined,
): boolean {
  return findAcceptance(sessionId, TERMS_VERSION) != null;
}

export function sessionIdFromCookieHeader(
  cookieHeader: string | null,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [name, ...rest] = part.trim().split("=");
    if (name === TERMS_SESSION_COOKIE) {
      const value = rest.join("=").trim();
      return value || null;
    }
  }
  return null;
}
