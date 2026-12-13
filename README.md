# Florida Property Due Diligence — Property Check

Florida property due-diligence tool: enter an address, get FEMA flood zone data, Florida DOR parcel details, hurricane evacuation zone, and Florida Building Code / ASCE 7-22 wind design context.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) for flood zone and Special Flood Hazard Area status.
3. Queries the [Florida DOR Statewide Cadastral](https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer) layer for parcel details.
4. Queries [Florida Know Your Zone / FDEM evacuation zones](https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Evacuation_Zones_20230608/FeatureServer).
5. Looks up Risk Category II ultimate wind speed: FBC High-Velocity Hurricane Zone statutory speeds for Miami-Dade/Broward, otherwise nearest [ASCE 7-22 Cat II wind contour](https://services1.arcgis.com/ZWOoUZbtaYePLlPw/arcgis/rest/services/windzones_cat2_asce7_22_jun21/FeatureServer). Marks wind-borne debris region when HVHZ or Vult ≥ 140 mph.
6. Shows a result card with source names and retrieval times.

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

Success response includes flood fields plus optional `parcel`, `evacuation`, and `wind` objects (each with a matching `*Error` string when the soft lookup fails).

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA + DOR + FDEM + wind) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA NFHL, Florida DOR cadastral, FDEM Know Your Zone, and FBC/ASCE 7-22 wind contour data; not endorsed by FEMA, FDOR, FDEM, or the Florida Building Commission. Verify with a licensed professional.
