import { NextResponse } from "next/server";
import {
  AddressGuardError,
  normalizeAddressInput,
} from "@/lib/guardrails/address";
import { clientKeyFromRequest } from "@/lib/guardrails/client-key";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";
import { buildParcelReport } from "@/lib/report/build-parcel-report";
import {
  pdfFilenameForReport,
  renderReportPdf,
} from "@/lib/report/render-pdf";
import { requestHasAcceptedTerms, TERMS_REQUIRED_ERROR } from "@/lib/terms/gate";

export const runtime = "nodejs";

/**
 * GET /api/report/pdf?address=...
 * Builds a live screening report and returns an application/pdf download.
 */
export async function GET(request: Request) {
  if (!(await requestHasAcceptedTerms(request))) {
    return NextResponse.json({ error: TERMS_REQUIRED_ERROR }, { status: 403 });
  }

  const url = new URL(request.url);
  let address: string;
  try {
    address = normalizeAddressInput(url.searchParams.get("address"));
  } catch (error) {
    const message =
      error instanceof AddressGuardError
        ? error.message
        : "Please provide an address string.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    consumeRateLimit(clientKeyFromRequest(request, "pdf"), {
      limit: 20,
      windowMs: 60_000,
    });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    throw error;
  }

  const result = await buildParcelReport(address);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  const pdf = await renderReportPdf(result.report, { includeMap: true });
  const filename = pdfFilenameForReport(result.report);

  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
