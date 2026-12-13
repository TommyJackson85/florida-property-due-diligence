# Florida Property Due Diligence — Property Check

Florida property due-diligence tool: enter an address, get FEMA flood zone data, Florida DOR parcel details, and hurricane evacuation zone.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) ArcGIS REST service (point-in-polygon) for flood zone and Special Flood Hazard Area status.
3. Queries the [Florida DOR Statewide Cadastral](https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer) layer for parcel ID, owner, site address, county, land area, and DOR use code.
4. Queries [Florida Know Your Zone / FDEM evacuation zones](https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Evacuation_Zones_20230608/FeatureServer) for hurricane evacuation zone, county, and order status.
5. Shows a result card with source names and retrieval times.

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
{ "address": "100 SE 2nd St, Miami, FL" }
```

Success response includes flood fields, optional `parcel` / `parcelError`, and optional `evacuation` / `evacuationError`. Locations outside mapped evacuation polygons return `evacuation.inEvacuationZone: false`.

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA + DOR parcel + FDEM evacuation) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA National Flood Hazard Layer, Florida DOR statewide cadastral, and Florida Know Your Zone (FDEM) data; not endorsed by FEMA, the Florida Department of Revenue, or FDEM. Verify with a licensed professional.
