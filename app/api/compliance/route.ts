import { NextResponse } from "next/server";
import { buildComplianceInventoryPayload } from "@/lib/compliance/inventory-payload";

export const runtime = "nodejs";

/**
 * GET /api/compliance
 * Machine-readable compliance inventory (not legal advice).
 */
export async function GET() {
  const body = buildComplianceInventoryPayload();
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
