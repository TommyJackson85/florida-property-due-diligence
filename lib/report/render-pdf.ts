/**
 * PDF renderer for a condo screening Report (pdf-lib).
 * Core rendering is pure when a map snapshot is supplied or includeMap is false.
 * When includeMap is true, soft-fetches an Esri basemap (failures skip the map).
 */

import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import { attributionNoticesForReport } from "@/lib/report/attribution";
import {
  OUTCOME_SCREENING_NOTE,
  REPORT_DISCLAIMER,
} from "@/lib/report/disclaimer";
import {
  buildMapSnapshot,
  type MapSnapshot,
} from "@/lib/report/map-snapshot";
import {
  buildScanSummary,
  type ScanSummary,
} from "@/lib/report/scan-summary";
import { geocodeConfirmationLines } from "@/lib/report/geocode-match";
import { snapshotFreshnessAlerts } from "@/lib/report/snapshot-freshness";
import { groupFindingsByCategory } from "@/lib/rules/placeholders";
import {
  CATEGORY_LABELS,
  FINDING_CATEGORIES,
  OUTCOME_LABELS,
  type Finding,
  type Report,
  type ReportPolygonGeoJson,
} from "@/lib/types/report";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_GAP = 3;
const MAP_DRAW_HEIGHT = 190;

const COLOR = {
  text: rgb(0.12, 0.14, 0.16),
  muted: rgb(0.4, 0.42, 0.45),
  accent: rgb(0.15, 0.35, 0.55),
  hold: rgb(0.72, 0.42, 0.1),
  pass: rgb(0.7, 0.15, 0.15),
  continue: rgb(0.12, 0.45, 0.28),
  rule: rgb(0.82, 0.84, 0.86),
  floodStroke: rgb(0.71, 0.33, 0.04),
  floodFill: rgb(0.96, 0.62, 0.04),
  parcelStroke: rgb(0.06, 0.46, 0.43),
  parcelFill: rgb(0.06, 0.46, 0.43),
  pin: rgb(0.06, 0.46, 0.43),
};

export type RenderPdfOptions = {
  /** ISO timestamp shown as generated-at (defaults to now). */
  generatedAt?: string;
  /** Prefetched map snapshot (skips network when provided, including null). */
  mapSnapshot?: MapSnapshot | null;
  /**
   * Soft-fetch a basemap when location exists and mapSnapshot is omitted.
   * API PDF export sets this true; unit tests leave it false.
   */
  includeMap?: boolean;
};

type DrawCtx = {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  fontBold: PDFFont;
  y: number;
};

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    // Hard-break overlong tokens.
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      let chunk = "";
      for (const ch of word) {
        const next = chunk + ch;
        if (font.widthOfTextAtSize(next, size) > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk = next;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function ensureSpace(ctx: DrawCtx, needed: number): void {
  if (ctx.y - needed >= MARGIN) return;
  ctx.page = ctx.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  ctx.y = PAGE_HEIGHT - MARGIN;
}

function drawLines(
  ctx: DrawCtx,
  lines: string[],
  opts: {
    size: number;
    font?: PDFFont;
    color?: ReturnType<typeof rgb>;
    indent?: number;
    lineHeight?: number;
  },
): void {
  const font = opts.font ?? ctx.font;
  const size = opts.size;
  const color = opts.color ?? COLOR.text;
  const indent = opts.indent ?? 0;
  const lineHeight = opts.lineHeight ?? size + LINE_GAP;

  for (const line of lines) {
    ensureSpace(ctx, lineHeight);
    ctx.page.drawText(line, {
      x: MARGIN + indent,
      y: ctx.y - size,
      size,
      font,
      color,
    });
    ctx.y -= lineHeight;
  }
}

function drawParagraph(
  ctx: DrawCtx,
  text: string,
  opts: {
    size: number;
    font?: PDFFont;
    color?: ReturnType<typeof rgb>;
    indent?: number;
    maxWidth?: number;
  },
): void {
  const font = opts.font ?? ctx.font;
  const indent = opts.indent ?? 0;
  const maxWidth = opts.maxWidth ?? CONTENT_WIDTH - indent;
  const lines = wrapText(text, font, opts.size, maxWidth);
  drawLines(ctx, lines, { ...opts, font });
}

function drawRule(ctx: DrawCtx): void {
  ensureSpace(ctx, 12);
  ctx.y -= 6;
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: PAGE_WIDTH - MARGIN, y: ctx.y },
    thickness: 0.75,
    color: COLOR.rule,
  });
  ctx.y -= 10;
}

function outcomeColor(outcome: Report["outcome"]) {
  if (outcome === "pass") return COLOR.pass;
  if (outcome === "continue") return COLOR.continue;
  return COLOR.hold;
}

function statusLabel(finding: Finding): string {
  if (finding.status === "found") return "Found";
  if (finding.status === "not_found") return "Not found";
  return "Unknown";
}

function findingSummary(finding: Finding): string {
  const bits = [
    `${finding.label} — ${statusLabel(finding)}`,
    finding.severity !== "info" ? `[${finding.severity}]` : null,
    finding.value,
  ].filter(Boolean);
  return bits.join(" · ");
}

function scanCountLine(summary: ScanSummary): string {
  const parts: string[] = [];
  if (summary.redFlagCount > 0) {
    parts.push(
      `${summary.redFlagCount} red flag${summary.redFlagCount === 1 ? "" : "s"}`,
    );
  }
  if (summary.watchCount > 0) {
    parts.push(
      `${summary.watchCount} watch${summary.watchCount === 1 ? "" : "es"}`,
    );
  }
  if (summary.lowConfidenceCount > 0) {
    parts.push(
      `${summary.lowConfidenceCount} need${summary.lowConfidenceCount === 1 ? "s" : ""} confirmation`,
    );
  }
  if (summary.unknownCount > 0) {
    parts.push(
      `${summary.unknownCount} unknown${summary.unknownCount === 1 ? "" : "s"}`,
    );
  }
  if (summary.notFoundCount > 0) {
    parts.push(`${summary.notFoundCount} not found`);
  }
  if (summary.checklistCount > 0) {
    parts.push(
      `${summary.checklistCount} doc request${summary.checklistCount === 1 ? "" : "s"}`,
    );
  }
  return parts.join(" · ");
}

function clipForPdf(value: string | null, max = 120): string | null {
  if (!value) return null;
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max).trimEnd()}…`;
}

function drawOutcomeScan(ctx: DrawCtx, report: Report): ScanSummary {
  const summary = buildScanSummary(report);

  drawParagraph(ctx, "Screening outcome", {
    size: 10,
    color: COLOR.muted,
    font: ctx.fontBold,
  });
  ctx.y -= 2;
  drawParagraph(ctx, OUTCOME_LABELS[summary.outcome], {
    size: 16,
    font: ctx.fontBold,
    color: outcomeColor(summary.outcome),
  });
  const counts = scanCountLine(summary);
  if (counts) {
    ctx.y -= 2;
    drawParagraph(ctx, counts, { size: 9, color: COLOR.muted });
  }
  ctx.y -= 4;
  for (const reason of summary.primaryReasons) {
    drawParagraph(ctx, `• ${reason}`, {
      size: 10,
      color: COLOR.text,
      indent: 4,
    });
    ctx.y -= 2;
  }
  for (const reason of summary.softReasons) {
    drawParagraph(ctx, `• ${reason}`, {
      size: 9,
      color: COLOR.muted,
      indent: 4,
    });
    ctx.y -= 2;
  }
  ctx.y -= 4;
  drawParagraph(
    ctx,
    OUTCOME_SCREENING_NOTE,
    { size: 9, color: COLOR.muted },
  );
  drawRule(ctx);

  drawParagraph(ctx, "Why this outcome", {
    size: 12,
    font: ctx.fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 4;
  if (report.whyOutcome.length === 0) {
    drawParagraph(ctx, "No structured rule triggers on this report.", {
      size: 9,
      color: COLOR.muted,
    });
  } else {
    for (const item of report.whyOutcome) {
      const label = item.findingLabel
        ? `${item.ruleId} · ${item.findingLabel}`
        : item.ruleId;
      drawParagraph(ctx, `• ${label} — ${item.detail}`, {
        size: 9,
        indent: 4,
      });
      ctx.y -= 2;
    }
  }
  drawRule(ctx);

  drawParagraph(ctx, "Audit trail", {
    size: 12,
    font: ctx.fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 4;
  drawParagraph(ctx, `Report ID: ${report.reportId}`, {
    size: 9,
    color: COLOR.text,
  });
  drawParagraph(ctx, `Rules version: ${report.audit.rulesVersion}`, {
    size: 9,
    color: COLOR.text,
  });
  const snapBits = [
    report.audit.snapshots.dbprCondo
      ? `DBPR condo ${report.audit.snapshots.dbprCondo}`
      : null,
    report.audit.snapshots.dbprSirs
      ? `DBPR SIRS ${report.audit.snapshots.dbprSirs}`
      : null,
    report.audit.snapshots.sunbiz
      ? `Sunbiz ${report.audit.snapshots.sunbiz}`
      : null,
  ].filter(Boolean);
  drawParagraph(
    ctx,
    `Snapshots: ${snapBits.length > 0 ? snapBits.join(" · ") : "none recorded"}`,
    { size: 9, color: COLOR.text },
  );
  const freshnessAlerts = snapshotFreshnessAlerts(report.audit.snapshots);
  for (const alert of freshnessAlerts) {
    drawParagraph(ctx, `Freshness: ${alert.detail}`, {
      size: 8,
      color: COLOR.hold,
    });
  }
  for (const note of report.audit.complianceNotes ?? []) {
    drawParagraph(ctx, `Compliance: ${note}`, {
      size: 8,
      color: COLOR.muted,
    });
  }
  drawParagraph(ctx, `Content hash: ${report.audit.contentHash}`, {
    size: 8,
    color: COLOR.muted,
  });
  drawRule(ctx);

  drawParagraph(ctx, "Needs attention", {
    size: 12,
    font: ctx.fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 4;
  if (summary.attention.length === 0) {
    drawParagraph(
      ctx,
      "No watch, red-flag, or low-confidence findings in this run — still verify the checklist and unknowns below.",
      { size: 10, color: COLOR.muted },
    );
  } else {
    drawParagraph(
      ctx,
      `${summary.attention.length} high-signal item${summary.attention.length === 1 ? "" : "s"} — details in findings below.`,
      { size: 9, color: COLOR.muted },
    );
    ctx.y -= 4;
    for (const finding of summary.attention) {
      const bits = [
        statusLabel(finding),
        finding.severity === "red_flag"
          ? "Red flag"
          : finding.severity === "watch"
            ? "Watch"
            : null,
        finding.matchConfidence === "low" ? "Needs confirmation" : null,
      ].filter(Boolean);
      const clipped = clipForPdf(finding.value);
      const line = clipped
        ? `• ${finding.label} — ${bits.join(" · ")} · ${clipped}`
        : `• ${finding.label} — ${bits.join(" · ")}`;
      drawParagraph(ctx, line, { size: 10, indent: 4 });
      ctx.y -= 2;
    }
  }
  drawRule(ctx);

  drawParagraph(ctx, "Document-request checklist", {
    size: 12,
    font: ctx.fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 4;
  if (report.checklist.length === 0) {
    drawParagraph(
      ctx,
      "No checklist items — items are derived only from evidence gaps and are never shown as cleared.",
      { size: 10, color: COLOR.muted },
    );
  } else {
    drawParagraph(
      ctx,
      `${report.checklist.length} request${report.checklist.length === 1 ? "" : "s"} derived from findings — not a clearance list.`,
      { size: 9, color: COLOR.muted },
    );
    ctx.y -= 4;
    for (const item of report.checklist) {
      const line = item.reason
        ? `• ${item.label} — ${item.reason}`
        : `• ${item.label}`;
      drawParagraph(ctx, line, { size: 10, indent: 4 });
      ctx.y -= 2;
    }
  }
  drawRule(ctx);

  return summary;
}

function slugForFilename(address: string): string {
  const slug = address
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "screening-report";
}

/**
 * Suggested Content-Disposition filename for a report PDF.
 */
export function pdfFilenameForReport(report: Report): string {
  return `florida-condo-screening-${slugForFilename(report.address)}.pdf`;
}

function projectToMap(
  lon: number,
  lat: number,
  bbox: MapSnapshot["bbox"],
  width: number,
  height: number,
): { x: number; y: number } {
  const x =
    ((lon - bbox.west) / Math.max(bbox.east - bbox.west, 1e-9)) * width;
  const y =
    ((bbox.north - lat) / Math.max(bbox.north - bbox.south, 1e-9)) * height;
  return { x, y };
}

function ringsFromGeometry(
  geometry: ReportPolygonGeoJson,
): number[][][] {
  if (geometry.type === "Polygon") {
    return geometry.coordinates as number[][][];
  }
  const first = (geometry.coordinates as number[][][][])[0] ?? [];
  return first;
}

function drawPolygonOverlay(
  page: PDFPage,
  geometry: ReportPolygonGeoJson,
  snapshot: MapSnapshot,
  originX: number,
  originY: number,
  drawWidth: number,
  drawHeight: number,
  opts: { stroke: RGB; fill: RGB; fillOpacity: number; borderWidth: number },
) {
  const scaleX = drawWidth / snapshot.width;
  const scaleY = drawHeight / snapshot.height;
  try {
    for (const ring of ringsFromGeometry(geometry)) {
      if (ring.length < 3) continue;
      const points = ring
        .filter((pt) => pt.length >= 2)
        .map(([lon, lat]) => {
          const p = projectToMap(
            lon!,
            lat!,
            snapshot.bbox,
            snapshot.width,
            snapshot.height,
          );
          return {
            x: originX + p.x * scaleX,
            y: originY + drawHeight - p.y * scaleY,
          };
        });
      if (points.length < 3) continue;

      // svg path coords are relative to (originX, originY) when using drawSvgPath's x/y.
      const rel = points.map((pt) => ({
        x: pt.x - originX,
        y: pt.y - originY,
      }));
      let path = `M ${rel[0]!.x} ${rel[0]!.y}`;
      for (let i = 1; i < rel.length; i++) {
        path += ` L ${rel[i]!.x} ${rel[i]!.y}`;
      }
      path += " Z";
      page.drawSvgPath(path, {
        x: originX,
        y: originY,
        color: opts.fill,
        opacity: opts.fillOpacity,
        borderColor: opts.stroke,
        borderWidth: opts.borderWidth,
        borderOpacity: 0.95,
      });
    }
  } catch {
    // skip bad geometry
  }
}

async function drawMapSection(
  ctx: DrawCtx,
  snapshot: MapSnapshot,
): Promise<void> {
  const drawWidth = CONTENT_WIDTH;
  const drawHeight = MAP_DRAW_HEIGHT;
  ensureSpace(ctx, drawHeight + 48);

  drawParagraph(ctx, "Location map (illustrative)", {
    size: 12,
    font: ctx.fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 2;
  drawParagraph(
    ctx,
    "Pin at geocoded address; teal outline is the DOR parcel when available; amber outline is the nearby FEMA flood hazard zone. Not a survey or flood determination. Basemap © Esri.",
    { size: 8, color: COLOR.muted },
  );
  ctx.y -= 6;

  const png = await ctx.doc.embedPng(snapshot.pngBytes);
  const originX = MARGIN;
  const originY = ctx.y - drawHeight;
  ctx.page.drawImage(png, {
    x: originX,
    y: originY,
    width: drawWidth,
    height: drawHeight,
  });

  if (snapshot.floodZoneGeometry) {
    drawPolygonOverlay(
      ctx.page,
      snapshot.floodZoneGeometry,
      snapshot,
      originX,
      originY,
      drawWidth,
      drawHeight,
      {
        stroke: COLOR.floodStroke,
        fill: COLOR.floodFill,
        fillOpacity: 0.25,
        borderWidth: 1.25,
      },
    );
  }
  if (snapshot.parcelGeometry) {
    drawPolygonOverlay(
      ctx.page,
      snapshot.parcelGeometry,
      snapshot,
      originX,
      originY,
      drawWidth,
      drawHeight,
      {
        stroke: COLOR.parcelStroke,
        fill: COLOR.parcelFill,
        fillOpacity: 0.1,
        borderWidth: 2,
      },
    );
  }

  const pin = projectToMap(
    snapshot.location.lon,
    snapshot.location.lat,
    snapshot.bbox,
    snapshot.width,
    snapshot.height,
  );
  const scaleX = drawWidth / snapshot.width;
  const scaleY = drawHeight / snapshot.height;
  ctx.page.drawCircle({
    x: originX + pin.x * scaleX,
    y: originY + drawHeight - pin.y * scaleY,
    size: 4,
    color: COLOR.pin,
    borderColor: rgb(1, 1, 1),
    borderWidth: 1.25,
  });

  ctx.y = originY - 8;
  drawRule(ctx);
}

/**
 * Render a screening Report to PDF bytes.
 */
export async function renderReportPdf(
  report: Report,
  options: RenderPdfOptions = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const generatedAt = options.generatedAt ?? new Date().toISOString();

  let mapSnapshot: MapSnapshot | null | undefined = options.mapSnapshot;
  if (mapSnapshot === undefined && options.includeMap) {
    mapSnapshot = await buildMapSnapshot(report);
  }

  const ctx: DrawCtx = {
    doc,
    page,
    font,
    fontBold,
    y: PAGE_HEIGHT - MARGIN,
  };

  drawParagraph(ctx, "Florida condo screening report", {
    size: 18,
    font: fontBold,
    color: COLOR.accent,
  });
  ctx.y -= 4;
  drawParagraph(ctx, report.address, {
    size: 12,
    font: fontBold,
  });
  const geocodeLines = geocodeConfirmationLines(report.geocode);
  for (const line of geocodeLines.lines) {
    drawParagraph(ctx, line, {
      size: 8,
      color: geocodeLines.differs ? COLOR.hold : COLOR.muted,
    });
  }
  ctx.y -= 2;
  drawParagraph(ctx, `Generated ${generatedAt}`, {
    size: 9,
    color: COLOR.muted,
  });
  drawRule(ctx);

  drawOutcomeScan(ctx, report);

  if (mapSnapshot) {
    await drawMapSection(ctx, mapSnapshot);
  }

  const grouped = groupFindingsByCategory(report.findings);
  for (const category of FINDING_CATEGORIES) {
    const findings = grouped[category];
    if (!findings.length) continue;

    ensureSpace(ctx, 36);
    drawParagraph(ctx, CATEGORY_LABELS[category], {
      size: 12,
      font: fontBold,
      color: COLOR.accent,
    });
    ctx.y -= 4;

    for (const finding of findings) {
      drawParagraph(ctx, findingSummary(finding), {
        size: 10,
        font: fontBold,
      });
      drawParagraph(
        ctx,
        `Source: ${finding.source}${finding.sourceUrl ? ` — ${finding.sourceUrl}` : ""}`,
        { size: 8, color: COLOR.muted, indent: 8 },
      );
      if (finding.retrievedAt) {
        drawParagraph(ctx, `Retrieved: ${finding.retrievedAt}`, {
          size: 8,
          color: COLOR.muted,
          indent: 8,
        });
      }
      if (finding.matchMethod) {
        drawParagraph(ctx, `Match: ${finding.matchMethod}`, {
          size: 8,
          color: COLOR.muted,
          indent: 8,
        });
      }
      if (finding.matchConfidence) {
        const confidenceLabel =
          finding.matchConfidence === "high"
            ? "High confidence"
            : finding.matchConfidence === "medium"
              ? "Medium confidence"
              : "Low confidence — needs confirmation";
        drawParagraph(ctx, confidenceLabel, {
          size: 8,
          color: COLOR.muted,
          indent: 8,
        });
      }
      if (finding.links?.length) {
        for (const link of finding.links) {
          drawParagraph(ctx, `${link.label}: ${link.url}`, {
            size: 8,
            color: COLOR.muted,
            indent: 8,
          });
        }
      }
      ctx.y -= 6;
    }
    drawRule(ctx);
  }

  drawParagraph(ctx, "Disclaimer", {
    size: 10,
    font: fontBold,
    color: COLOR.muted,
  });
  ctx.y -= 2;
  drawParagraph(ctx, REPORT_DISCLAIMER, {
    size: 8,
    color: COLOR.muted,
  });
  for (const notice of attributionNoticesForReport(report)) {
    ctx.y -= 2;
    drawParagraph(ctx, notice, {
      size: 8,
      color: COLOR.muted,
    });
  }

  return doc.save();
}
