# Florida Property Due Diligence — Property Check

Florida property due-diligence tool: enter an address, get FEMA flood zone data, Florida DOR parcel details, hurricane evacuation zone, FBC/ASCE wind design context, nearby FDEP cleanup / brownfield sites, Florida Geological Survey sinkhole / subsidence context, USFWS National Wetlands Inventory context, FDEP Coastal Construction Control Line proximity, FDEM/RPC storm surge (SLOSH MOM) zones, FDEP statewide FLUCCS land use / land cover, NOAA sea level rise inundation screening, FDEP FL-SOLARIS conservation / state lands context, Outstanding Florida Waters screening, FDEP Environmental Resource Permits nearby, FDEP storage tank (STCM) facilities / petroleum discharges, FDEP CHAZ hazardous-waste facilities, FDEP Institutional Controls Registry sites, FDEP Impaired Waters (IWR / TMDL) screening, FDEP Underground Injection Control wells, FDEP WAFR wastewater / NPDES stormwater facilities, FDEP Public Water Supply plants, wells, and lead service line inventories, FDEP Aquatic Preserves / public beach access, FDEP septic-system inventory points, FDEP Statewide BMAP / alternative restoration plans, FDEP Mitigation Banks, FDEP Numeric Nutrient Criteria (NNC), FDEP Aquifer DRASTIC groundwater vulnerability, FDEP Air Resource Management (ARMS) facilities / current air quality, and FDEP Clean Marinas / Clean Vessel Act pumpouts.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## What it does

1. Geocodes the address with the free [US Census Geocoder](https://geocoding.geo.census.gov/geocoder/).
2. Queries the [FEMA National Flood Hazard Layer (NFHL)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer) for flood zone and Special Flood Hazard Area status.
3. Queries the [Florida DOR Statewide Cadastral](https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer) layer for parcel details.
4. Queries [Florida Know Your Zone / FDEM evacuation zones](https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Evacuation_Zones_20230608/FeatureServer).
5. Looks up Risk Category II ultimate wind speed (HVHZ statutory or nearest ASCE 7-22 Cat II contour).
6. Queries [FDEP Cleanup Sites](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/CLEANUP_SP/MapServer) within 0.5 mile and checks [Brownfield Sites](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/BROWNFIELD_AREAS/MapServer) point-in-polygon.
7. Queries [FGS Subsidence Incident Reports](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_SUBSIDENCE/MapServer) within 2 miles and [FGS Sinkhole Types](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_PUBLIC/MapServer) area at the point.
8. Queries the [USFWS National Wetlands Inventory](https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer) for point-in-polygon wetland status and nearby wetlands within 0.5 mile.
9. Queries [FDEP Coastal Construction Control Lines](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/COASTAL_ENV_PERM/MapServer) for nearest CCCL proximity within 1 mile.
10. Queries [FDEM / RPC Storm Surge Zones](https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Storm_Surge_Zones_FeatureLayer/FeatureServer) (SLOSH MOM category bands).
11. Queries [FDEP Statewide Land Use / Land Cover](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATEWIDE_LU_2004_2013/MapServer) (FLUCCS) at the point.
12. Queries [NOAA Sea Level Rise](https://taurus.at.geoplan.ufl.edu/arcgis/rest/services/SLR) inundation rasters (via UF GeoPlan / FGDL 2022) for 1, 2, 3, and 6 ft above MHHW.
13. Queries [FDEP FL-SOLARIS / STATE_OWNED_LANDS](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATE_OWNED_LANDS/MapServer) for conservation owned lands, conservation easements, and state-owned lands at the point, plus nearby conservation owned lands within 0.5 mile.
14. Queries [FDEP Outstanding Florida Waters](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/OFW/MapServer) at the point and nearby OFWs within 1 mile.
15. Queries [FDEP Environmental Resource Permits](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/ERP/MapServer) (from PA) within 0.5 mile and nearby ERP conservation easement points.
16. Queries [FDEP Storage Tank Contamination Monitoring (STCM)](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/DWM_STCM/MapServer) registered tank facilities and petroleum contamination (PCTS) discharges within 0.5 mile.
17. Queries [FDEP CHAZ Hazardous Waste Facilities](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/CHAZ/MapServer) within 0.5 mile.
18. Queries the [FDEP Institutional Controls Registry](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/DWM_WASTE_ICR_BACKG/MapServer) at the point and nearby ICR boundaries within 2 miles.
19. Queries [FDEP Impaired Waters](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/IMPAIRED_WATERS/MapServer) at the point and nearby impaired WBIDs within 1 mile.
20. Queries [FDEP Underground Injection Control](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/WRM_UIC_PUBLIC/MapServer) Class V wells within 0.5 mile and Class I wells within 5 miles.
21. Queries [FDEP Wastewater Facility Regulation (WAFR)](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/WAFR/MapServer) wastewater facilities within 2 miles and NPDES stormwater facilities / activities within 0.5 mile.
22. Queries [FDEP Public Water Supply (PWS)](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/PWS/MapServer) plants, wells, and lead service line inventories within 10 miles.
23. Queries [FDEP Aquatic Preserves](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/AQUATIC_PRESERVES/MapServer) at the point, nearby preserves within 1 mile, and public beach access sites within 1 mile.
24. Queries [FDEP Septic Systems](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/SEPTIC_SYSTEMS/MapServer) inventory points within 1 mile.
25. Queries [FDEP Statewide BMAP](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATEWIDE_BMAP/MapServer) Basin Management Action Plans, springs priority focus areas, and alternative restoration plans at the point and within 5 miles.
26. Queries [FDEP Mitigation Banks](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/MITIGATION_BANKS/MapServer) service areas at the point and bank polygons within 25 miles.
27. Queries [FDEP Numeric Nutrient Criteria (NNC)](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/NNC/MapServer) stream nutrient region at the point, plus estuary and coastal NNC segments within 5 miles.
28. Queries [FDEP Aquifer DRASTIC](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/AQUIFER/MapServer) groundwater vulnerability ratings (general + pesticide) for surficial, intermediate, and Floridan aquifers at the point.
29. Queries [FDEP Air Resource Management (ARMS)](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/ARMS/MapServer) air facilities within 1 mile and current air-quality monitors within 5 miles.
30. Queries [FDEP Clean Marinas / Clean Vessel Act](https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/OSI_DATA/MapServer) designated Clean Marinas and CVA pumpout locations within 1 mile.
31. Shows a result card with an at-a-glance risk summary, collapsible detail sections, and plain-language notes for common flood / surge / FLUCCS codes.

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

Success response includes flood fields plus optional `parcel`, `evacuation`, `wind`, `contamination`, `sinkhole`, `wetlands`, `cccl`, `surge`, `landUse`, `seaLevelRise`, `conservation`, `ofw`, `erp`, `tanks`, `hazwaste`, `icr`, `impaired`, `uic`, `wafr`, `pws`, `aquatic`, `septic`, `bmap`, `mitigation`, `nnc`, `aquifer`, `arms`, and `cleanMarina` objects (each with a matching `*Error` string when the soft lookup fails).

## Tests

```bash
npm test
```

Vitest covers a known Florida address (live Census + FEMA + DOR + FDEM + wind + FDEP + FGS + NWI + CCCL + surge + FLUCCS + SLR + conservation lands + OFW + ERP + STCM tanks + CHAZ + ICR + impaired waters + UIC + WAFR wastewater + PWS + aquatic preserves + septic systems + BMAP / restoration plans + mitigation banks + NNC + aquifer DRASTIC + ARMS air quality + Clean Marinas / CVA pumpouts) and an invalid address.

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA NFHL, Florida DOR cadastral, FDEM Know Your Zone and storm surge zones, FBC/ASCE 7-22 wind contours, FDEP cleanup/brownfield, CCCL, FLUCCS land-use, FL-SOLARIS conservation / state lands, Outstanding Florida Waters, Environmental Resource Permit, STCM storage-tank, CHAZ hazardous-waste, Institutional Controls Registry, Impaired Waters, Underground Injection Control, WAFR wastewater / NPDES stormwater, Public Water Supply (PWS / LSLI), Aquatic Preserves / public beach access, septic-system inventory, Statewide BMAP / alternative restoration plan, Mitigation Banks, Numeric Nutrient Criteria (NNC), Aquifer DRASTIC, Air Resource Management (ARMS) / current air-quality data, and Clean Marinas / Clean Vessel Act pumpouts, Florida Geological Survey subsidence / sinkhole-type data, USFWS National Wetlands Inventory, and NOAA sea level rise screening data; not endorsed by FEMA, FDOR, FDEM, the Florida Building Commission, FDEP, FGS, USFWS, or NOAA. Verify with a licensed professional.
