import { NextResponse } from "next/server";
import { buildComplianceInventoryPayload } from "@/lib/compliance/inventory-payload";
import { clientKeyFromRequest } from "@/lib/guardrails/client-key";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";

export const runtime = "nodejs";

/**
 * GET /api/compliance
 * Machine-readable compliance inventory (not legal advice).
 */
export async function GET(request: Request) {
  try {
    consumeRateLimit(clientKeyFromRequest(request, "compliance"), {
      limit: 60,
      windowMs: 60_000,
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json(
        { error: "Too many compliance inventory requests. Wait a minute and try again." },
        { status: 429 },
      );
    }
    throw error;
  }

  const body = buildComplianceInventoryPayload();
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
