# Florida Property Due Diligence — Property Check

Florida property due-diligence tool: enter an address, get FEMA flood zone data, Florida DOR parcel details, hurricane evacuation zone, FBC/ASCE wind design context, nearby FDEP cleanup / brownfield sites, and Florida Geological Survey sinkhole / subsidence context.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) for flood zone and Special Flood Hazard Area status.
3. Queries the [Florida DOR Statewide Cadastral](https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer) layer for parcel details.
4. Queries [Florida Know Your Zone / FDEM evacuation zones](https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Evacuation_Zones_20230608/FeatureServer).
5. Looks up Risk Category II ultimate wind speed (HVHZ statutory or nearest ASCE 7-22 Cat II contour).
6. Queries [FDEP Cleanup Sites](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/CLEANUP_SP/MapServer) within 0.5 mile and checks [Brownfield Sites](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/BROWNFIELD_AREAS/MapServer) point-in-polygon.
7. Queries [FGS Subsidence Incident Reports](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_SUBSIDENCE/MapServer) within 2 miles and [FGS Sinkhole Types](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_PUBLIC/MapServer) area at the point.
8. Shows a result card with source names and retrieval times.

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

Success response includes flood fields plus optional `parcel`, `evacuation`, `wind`, `contamination`, and `sinkhole` objects (each with a matching `*Error` string when the soft lookup fails).

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA + DOR + FDEM + wind + FDEP + FGS) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA NFHL, Florida DOR cadastral, FDEM Know Your Zone, FBC/ASCE 7-22 wind contours, FDEP cleanup/brownfield data, and Florida Geological Survey subsidence / sinkhole-type data; not endorsed by FEMA, FDOR, FDEM, the Florida Building Commission, FDEP, or FGS. Verify with a licensed professional.
