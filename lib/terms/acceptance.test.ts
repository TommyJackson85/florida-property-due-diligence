import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as checkPost } from "@/app/api/check/route";
import { GET as pdfGet } from "@/app/api/report/pdf/route";
import { GET as termsGet, POST as termsPost } from "@/app/api/terms/route";
import {
  acceptanceStorePath,
  findAcceptance,
  hashClientIp,
  hasAcceptedCurrentTerms,
  recordTermsAcceptance,
  type TermsAcceptanceRecord,
} from "@/lib/terms/acceptance";
import {
  TERMS_DRAFT_HEADING,
  TERMS_SECTIONS,
  TERMS_VERSION,
} from "@/lib/terms/document";

const previousStore = process.env.TERMS_ACCEPTANCE_STORE;
const previousPepper = process.env.TERMS_ACCEPTANCE_PEPPER;

beforeEach(() => {
  const dir = mkdtempSync(path.join(tmpdir(), "fpdd-terms-"));
  process.env.TERMS_ACCEPTANCE_STORE = path.join(dir, "acceptances.json");
  process.env.TERMS_ACCEPTANCE_PEPPER = "test-pepper";
});

afterEach(() => {
  if (previousStore === undefined) delete process.env.TERMS_ACCEPTANCE_STORE;
  else process.env.TERMS_ACCEPTANCE_STORE = previousStore;
  if (previousPepper === undefined) delete process.env.TERMS_ACCEPTANCE_PEPPER;
  else process.env.TERMS_ACCEPTANCE_PEPPER = previousPepper;
});

describe("draft terms document", () => {
  it("is a counsel draft with the required topics and placeholders", () => {
    expect(TERMS_DRAFT_HEADING).toBe("DRAFT: pending counsel review");
    const text = TERMS_SECTIONS.flatMap((section) => [
      section.title,
      ...section.paragraphs,
    ]).join("\n");
    expect(text).toContain("not legal, financial, insurance, engineering, inspection, or flood-determination advice");
    expect(text).toContain("not found or unknown is not");
    expect(text).toContain("estimates");
    expect(text).toContain("do not endorse");
    expect(text).toContain("not an evacuation tool");
    expect(text).toContain("[GOVERNING VENUE]");
    expect(text).toContain("may not scrape");
    expect(text).toContain("right to upload");
    expect(text).toContain("does not provide a document-upload feature");
    expect(text).toContain(
      "This product uses the Federal Emergency Management Agency's OpenFEMA API",
    );
    expect(text).toContain("[PRIVACY SUMMARY URL]");
    expect(text).toContain("[EFFECTIVE DATE]");
    expect(text).not.toMatch(/Inc\.|LLC/);
  });
});

describe("terms acceptance versioning", () => {
  it("does not treat an older version as acceptance of the current version", () => {
    recordTermsAcceptance({
      sessionId: "session-old",
      termsVersion: "draft-previous",
      acceptedAt: "2026-12-01T00:00:00.000Z",
    });
    expect(findAcceptance("session-old", "draft-previous")?.termsVersion).toBe(
      "draft-previous",
    );
    expect(hasAcceptedCurrentTerms("session-old")).toBe(false);
  });

  it("records the current version for a session", () => {
    recordTermsAcceptance({
      sessionId: "session-current",
      acceptedAt: "2026-12-19T12:00:00.000Z",
    });
    expect(hasAcceptedCurrentTerms("session-current")).toBe(true);
    expect(findAcceptance("session-current")?.termsVersion).toBe(TERMS_VERSION);
  });

  it("hashes the client IP only when a pepper is configured", () => {
    expect(hashClientIp("203.0.113.10")).toMatch(/^[a-f0-9]{64}$/);
    expect(hashClientIp("203.0.113.10")).not.toBe("203.0.113.10");
    delete process.env.TERMS_ACCEPTANCE_PEPPER;
    expect(hashClientIp("203.0.113.10")).toBeNull();
  });
});

describe("terms gate", () => {
  it("blocks /api/check until the current terms version is accepted", async () => {
    const blocked = await checkPost(
      new Request("http://localhost/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: "40 Alton Road, Miami Beach, FL" }),
      }),
    );
    expect(blocked.status).toBe(403);

    const rejected = await termsPost(
      new Request("http://localhost/api/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "draft-previous" }),
      }),
    );
    expect(rejected.status).toBe(409);

    const pdfBlocked = await pdfGet(
      new Request(
        "http://localhost/api/report/pdf?address=40%20Alton%20Road%2C%20Miami%20Beach%2C%20FL",
      ),
    );
    expect(pdfBlocked.status).toBe(403);

    const accepted = await termsPost(
      new Request("http://localhost/api/terms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        },
        body: JSON.stringify({ version: TERMS_VERSION }),
      }),
    );
    expect(accepted.status).toBe(200);
    const cookie = accepted.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("fpdd_terms_session=");
    const sessionCookie = cookie.split(";")[0] ?? "";

    const stored = JSON.parse(readFileSync(acceptanceStorePath(), "utf8")) as {
      records: TermsAcceptanceRecord[];
    };
    expect(stored.records).toHaveLength(1);
    expect(stored.records[0]?.termsVersion).toBe(TERMS_VERSION);
    expect(stored.records[0]?.acceptedAt).toBeTruthy();
    expect(stored.records[0]?.ipHash).toBe(hashClientIp("203.0.113.10"));
    expect(JSON.stringify(stored)).not.toContain("203.0.113.10");

    const status = await termsGet(
      new Request("http://localhost/api/terms", {
        headers: { cookie: sessionCookie },
      }),
    );
    const body = (await status.json()) as { accepted: boolean; version: string };
    expect(body.accepted).toBe(true);
    expect(body.version).toBe(TERMS_VERSION);

    const unblocked = await checkPost(
      new Request("http://localhost/api/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: sessionCookie,
        },
        body: "not-json",
      }),
    );
    expect(unblocked.status).toBe(400);
  });
});
