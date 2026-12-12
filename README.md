# Florida Property Due Diligence — Property Check

Florida property due-diligence tool: enter an address, get FEMA flood zone data and Florida DOR parcel details.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) ArcGIS REST service (point-in-polygon) for flood zone and Special Flood Hazard Area status.
3. Queries the [Florida DOR Statewide Cadastral](https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer) layer for parcel ID, owner, site address, county, land area, and DOR use code.
4. Shows a result card with source names and retrieval times.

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

Success response includes flood fields plus an optional `parcel` object (`null` with `parcelError` when no Florida parcel is found).

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA + DOR parcel calls) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA National Flood Hazard Layer and Florida DOR statewide cadastral data; not endorsed by FEMA or the Florida Department of Revenue. Verify with a licensed professional.
