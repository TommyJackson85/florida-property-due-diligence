# Florida Property Due Diligence — Flood Zone Check

First slice of a Florida property due-diligence tool: enter an address, get FEMA flood zone data.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) ArcGIS REST service (point-in-polygon) for flood zone and Special Flood Hazard Area status.
3. Shows a result card with source name and retrieval time.

No API keys are required.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## API

`POST /api/check`

```json
{ "address": "1600 E Sunrise Blvd, Fort Lauderdale, FL" }
```

Success response:

```json
{
  "address": "1600 E SUNRISE BLVD, FORT LAUDERDALE, FL, 33304",
  "lat": 26.137175,
  "lon": -80.127643,
  "floodZone": "AE",
  "inSpecialFloodHazardArea": true,
  "source": "FEMA National Flood Hazard Layer",
  "retrievedAt": "2026-12-02T15:00:00.000Z"
}
```

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA calls) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA National Flood Hazard Layer data; not endorsed by FEMA. Verify with a licensed professional.
