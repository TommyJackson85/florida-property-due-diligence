/**
 * Pure PDF renderer for a condo screening Report (pdf-lib).
 * Does not fetch network data — callers pass a fully built Report.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { REPORT_DISCLAIMER } from "@/lib/report/disclaimer";
import { groupFindingsByCategory } from "@/lib/rules/placeholders";
import {
  CATEGORY_LABELS,
  FINDING_CATEGORIES,
  OUTCOME_LABELS,
  type Finding,
  type Report,
} from "@/lib/types/report";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_GAP = 3;

const COLOR = {
  text: rgb(0.12, 0.14, 0.16),
  muted: rgb(0.4, 0.42, 0.45),
  accent: rgb(0.15, 0.35, 0.55),
  hold: rgb(0.72, 0.42, 0.1),
  pass: rgb(0.7, 0.15, 0.15),
  continue: rgb(0.12, 0.45, 0.28),
  rule: rgb(0.82, 0.84, 0.86),
};

export type RenderPdfOptions = {
  /** ISO timestamp shown as generated-at (defaults to now). */
  generatedAt?: string;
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
  ctx.y -= 2;
  drawParagraph(ctx, `Generated ${generatedAt}`, {
    size: 9,
    color: COLOR.muted,
  });
  drawRule(ctx);

  drawParagraph(ctx, "Screening outcome", {
    size: 10,
    color: COLOR.muted,
    font: fontBold,
  });
  ctx.y -= 2;
  drawParagraph(ctx, OUTCOME_LABELS[report.outcome], {
    size: 16,
    font: fontBold,
    color: outcomeColor(report.outcome),
  });
  ctx.y -= 4;
  for (const reason of report.outcomeReasons) {
    drawParagraph(ctx, `• ${reason}`, {
      size: 10,
      color: COLOR.text,
      indent: 4,
    });
    ctx.y -= 2;
  }
  ctx.y -= 4;
  drawParagraph(
    ctx,
    "Screening only — Continue is not a clean bill of health. Continue / Hold / Pass is not legal, financial, or insurance advice.",
    { size: 9, color: COLOR.muted },
  );
  drawRule(ctx);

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

  drawParagraph(ctx, "Document-request checklist", {
    size: 12,
    font: fontBold,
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

  return doc.save();
}
