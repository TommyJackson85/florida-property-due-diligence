import type { ReportGeocode } from "@/lib/types/report";
import { CENSUS_NOTICE } from "@/lib/report/attribution";
import { geocodeConfirmationLines } from "@/lib/report/geocode-match";

type GeocodeMatchNoteProps = {
  geocode: ReportGeocode | null | undefined;
};

/**
 * Confirm the Census geocoder match under the report address.
 * Never claims title / survey verification.
 */
export function GeocodeMatchNote({ geocode }: GeocodeMatchNoteProps) {
  const { differs, lines } = geocodeConfirmationLines(geocode);
  if (lines.length === 0 || !geocode) return null;

  return (
    <div
      className={`mt-2 space-y-0.5 text-xs ${differs ? "text-accent" : "text-muted"}`}
    >
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>
        Source:{" "}
        <a
          href={geocode.sourceUrl}
          className="text-accent underline-offset-2 hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          {geocode.source}
        </a>
      </p>
      <p>{CENSUS_NOTICE}</p>
    </div>
  );
}
