# Florida Property Due Diligence — Condo Screening

Florida condo due-diligence **screening** tool for property flippers: public-records findings with a screening outcome label (no screened issues found in checked sources / needs document review / material blockers) and a document-request checklist. Informational only — not legal, financial, or insurance advice. A continue label is not a clearance.

**Stack:** Next.js (App Router) + TypeScript + Tailwind. No database, auth, or payments yet.

## Condo screening roadmap

Numbers are **GitHub pull request** numbers (not a separate sequence).

| GH # | Focus | Status |
| --- | --- | --- |
| 31 | Data model (`Finding` / `Report`) + report skeleton UI | Done |
| 32 | Parcel and building facts | Done |
| 33 | DBPR condo / SIRS status | Done |
| 34 | Milestone inspection due-date estimate | Done |
| 36 | Association standing (Sunbiz) | Done |
| 37 | Flood (FEMA + OpenFEMA context) | Done |
| 38 | Litigation (manual-assist links) | Done |
| 39 | Document-request checklist generator | Done |
| 40 | Continue / hold / pass rules engine | Done |
| 41 | Guardrails and hardening | Done |
| 42 | PDF export | Done |
| 43 | Validation run on real buildings | Done |
| 44 | Collapsed environmental context on `/report` | Done |
| 45 | Isolate env GIS from core deadline; unknown on env failure | Done |
| 46 | Small Leaflet map on `/report` (pin + flood zone) | Done |
| 47 | Parcel boundary outline on report map | Done |
| 48 | Map layer toggles (evac / wetlands) | Done |
| 49 | PDF map snapshot | Done |
| 50 | Story count from SIRS floors / ≥3 inference | Done |
| 51 | SIRS phase-aware name matching | Done |
| 52 | DBPR street-core address matching (no city false hits) | Done |
| 53 | Re-run validation after matcher fixes | Done |
| 54 | Report UX — scan-friendly outcome / attention | Done |
| 55 | Milestone clarity (short copy, no duplicate Holds) | Done |
| 56 | PDF scan parity (outcome / attention / checklist order) | Done |
| 57 | Sunbiz depth (ASN/CONDOS normalize, condo-name keys, clearer misses) | Done |
| 58 | Validation re-run after milestone / PDF / Sunbiz stack | Done |
| 59 | Recent screening lookups on this device (localStorage) | Done |
| 60 | Checklist request marks on this device (localStorage) | Done |
| 61 | Copy shareable report link | Done |
| 62 | Screening notes on this device (localStorage) | Done |
| 63 | Screening lookup loading / progress UX | Done |
| 64 | Condo screening as home entry (`/` → report; GIS on `/gis`) | Done |
| 65 | Compare two screenings side by side | Done |
| 66 | Validation re-run after productization stack | Done |
| 67 | Compare lookup loading / progress UX | Done |
| 68 | Report table view + CSV (Excel) export | Done |
| 69 | GitHub Actions CI (typecheck, unit tests, lint) | Done |
| 70 | Saved screenings on this device (localStorage) | Done |
| 71 | Document-request assist (assessments / dues / master insurance) | Done |
| 72 | Compare picks from saved / recent on this device | Done |
| 73 | Clear all screening data on this device | Done |
| 74 | Validation re-run after device + document-assist stack | Done |
| 75 | Copy shareable compare link | Done |
| 76 | Compare table horizontal scroll cues | Done |
| 77 | Print-friendly report (browser print) | Done |
| 78 | Evacuation zone + wind design findings | Done |
| 79 | Evac/wind follow-up (shared query, mergeFinding, provenance) | Done |
| 80 | Reproducibility audit trail + why-this-outcome | Done |
| 81 | Evidence panel (source / match / confidence) | Done |
| 82 | Needs-attention strip for low-confidence findings | Done |
| 83 | Snapshot freshness warnings (DBPR / Sunbiz) | Done |
| 84 | Table/CSV export: evidence + audit fields | Done |
| 85 | Geocode matched-address confirmation | Done |
| 86 | Copy report ID + content hash | Done |
| 87 | Compare: report ID + needs-confirmation | Done |
| 88 | Compare CSV export (audit + differs) | Done |
| 89 | Compare: snapshot freshness alerts | Done |
| 90 | Copy compare report IDs + hashes | Done |
| 91 | Compare: geocode match confirmation | Done |
| 92 | Compare: needs-attention strip | Done |
| 93 | Compare: rules version mismatch | Done |
| 94 | Compare: differs-only table filter | Done |
| 95 | Compare: content hash metric | Done |
| 96 | Print-friendly compare | Done |
| 104 | Source compliance register (technical inventory) | Done |
| 105 | Report map on Leaflet only (drop Hippocratic react-leaflet) | Done |
| 106 | Snapshot redistribution notice (`data/NOTICE.md`) | Done |
| 107 | Drop unused SIRS `*.raw.csv` from the repo | Done |
| 108 | Runtime npm dependency licence inventory | Done |
| 109 | Compliance notes on report audit trail | Done |
| 110 | Export compliance notes in PDF + CSV | Done |
| 111 | Compare: compliance notes (UI + CSV) | Done |
| 112 | Compliance open-items register (counsel / do-not-merge) | Done |
| 113 | Shared User-Agent module + anti-spoof script guard | Done |
| 114 | Open items on audit compliance notes | Done |
| 115 | `/compliance` operator handoff page | Done |
| 116 | `/api/compliance` JSON + audit trail link | Done |
| 117 | Compare: Snapshots dates metric (table + headers) | Done |
| 118 | Rate-limit `/api/compliance` + shared client key | Done |
| 119 | Mark #97 superseded + compliance nav on compare/report | Done |
| 120 | Clear recurring CI lint annotations | Done |
| 121 | CI: checkout/setup-node v5 (Node 24 actions runtime) | Done |
| 122 | Compare print: Snapshots as-of lines | Done |
| 123 | Source register: recorded terms URLs pending counsel | Done |
| 124 | Keep raw DBPR / Sunbiz extracts out of the public repo | Done |
| 125 | Outcome wording: no “hard blockers”; drop Hold: reasons | Done |
| 126 | Source attribution notices for OpenFEMA, Census, and NFHL | Done |
| 127 | Draft /terms and server-recorded acceptance | Done |

**Draft terms:** no terms page existed, so [`/terms`](./app/terms/page.tsx) was created. It is headed `DRAFT: pending counsel review` and is not legal advice. Screening use is gated on a server-recorded acceptance of the current terms version (`lib/terms/acceptance.ts`). The version is shown on [`/compliance`](./app/compliance/page.tsx).

**Data rules:** every field is `found`, `not_found`, or `unknown`. Missing data is never treated as safe. Each finding stores `value`, `source`, `sourceUrl`, and `retrievedAt`. Providers live under `lib/providers/*`; scoring under `lib/rules/*` (pure, no network).

**Source compliance:** `lib/compliance/source-register.ts` lists each upstream feed (access method, auth, redistribution mode, recorded terms URL if any, commercial-use status). Reviewed rows also carry `termsNotes`, `reviewedOn`, and `reviewedBy` (`AI summary, pending counsel`). Unread sources keep `termsUrl=null` and `termsNotes` “Not yet reviewed”. Values default to `unknown` until counsel verifies — recording a terms URL is not clearance. This is a technical inventory, not legal advice.

**Open compliance items:** `lib/compliance/open-items.ts` tracks what is still `needs_counsel` (snapshot redistribution / terms URLs) or `do_not_merge` (PR #98 browser-UA spoof). Not legal advice. Those statuses also appear on `report.audit.complianceNotes`. Operator handoff: [`/compliance`](./app/compliance/page.tsx) and [`/api/compliance`](./app/api/compliance/route.ts).

**Upstream User-Agent:** `lib/http/user-agent.shared.mjs` is the single string for app fetches and `scripts/refresh-dbpr-condo-snapshots.mjs`. Tests reject browser UA spoofs in refresh scripts.

**Map licensing:** the report map uses Leaflet (`BSD-2-Clause`) directly. `react-leaflet` (Hippocratic-2.1) is not a dependency.

**Dependency licences:** `lib/compliance/dependency-licences.ts` inventories direct `package.json` runtime deps (SPDX + purpose) and forbids re-adding `react-leaflet`.

**Audit compliance notes:** `lib/compliance/compliance-notes.ts` attaches operator flags (uncleared snapshot redistribution, Leaflet-only map) to `report.audit.complianceNotes` (not part of contentHash). PDF / report CSV / compare UI + compare CSV echo the same notes.

**Local extracts:** `data/NOTICE.md` + `lib/compliance/snapshot-redistribution.ts` flag DBPR/Sunbiz raw snapshots as **not cleared** for commercial redistribution until counsel updates the register. Raw condo CSVs, SIRS JSON, and Sunbiz `entities.json` are gitignored and are not served by public routes or exports. Missing local files keep those findings `unknown`. Earlier public git history still contains copies; history is not rewritten here.

**FDEP GIS layers:** further FDEP layer PRs remain **paused** for condo screening. A collapsed “Environmental context” section on `/report` reuses a high-signal subset (cleanup/brownfield, tanks, wetlands, sinkhole, CCCL). Full multi-layer GIS lives on [`/gis`](./app/gis/page.tsx); [`/`](./app/page.tsx) is the condo screening entry.

## Report skeleton (PR 1)

- Types: `lib/types/report.ts`
- Placeholder findings (pure): `lib/rules/placeholders.ts`
- Demo report: `lib/report/fixture.ts`
- UI: [`/report`](./app/report/page.tsx) — findings grouped by Structure, Reserves, Financial, Insurance, Litigation, Flood, Entity
- Recent lookups: device-local list under the address form (`localStorage`, clearable) — not account history
- Saved screenings: pinned addresses (optional short name) under the same form — survive the recent-list cap and a recent-list clear
- Clear device data: one control removes recent lookups, saved pins, notes, and checklist marks on this browser (confirm + reload)
- Screening notes: device-local textarea per address (`localStorage`) — personal working text, not findings
- Lookup progress: staged status while the ~45s public-records assemble runs (`ScreeningLookupShell` + `loading.tsx`)
- Compare: [`/compare`](./app/compare/page.tsx) runs two addresses in parallel and highlights differing outcome / key findings; staged progress while both lookups run (`CompareLookupShell` + `loading.tsx`); pick A/B from saved or recent on this device; **Copy compare link** shares `/compare?a=…&b=…` only

## Parcel and building facts (PR 2)

- Provider: `lib/providers/parcel.ts` — Florida DOR Statewide Cadastral (no owner names)
- Pure mapper: `lib/rules/parcel-findings.ts` → `year_built`, `stories` (unknown in statewide layer unless a count is present), `property_use`, `assessed_value`, `last_sale`
- Story count enrichment: `lib/rules/stories.ts` — uses cadastral count when present, else SIRS `floors`, else infers **≥3** when a SIRS filing is found (§718.112 SIRS applies to buildings three or more habitable stories); exact count still requested when inferred
- Report builder: `lib/report/build-parcel-report.ts`
- UI: submit an address on [`/report`](./app/report/page.tsx) to merge live parcel findings into the skeleton report (outcome still defaults to hold)

## DBPR condo / SIRS (PR 3)

- Snapshots: local gitignored `data/dbpr/condo/*.csv` (5 regional DBPR extracts, ~weekly) and `data/dbpr/sirs/*.json` (Qlik list exports; ~10.5k rows after Cloudflare-gated pull). Not committed.
- Providers: `lib/providers/dbpr/condo-registry.ts`, `lib/providers/dbpr/sirs.ts`
- Pure mapper: `lib/rules/dbpr-findings.ts` → `dbpr_condo_project`, `sirs_filing`
- Refresh: `npm run refresh:dbpr-condo` (identifying UA only — if Cloudflare returns 403, **download the CSVs manually** in a browser from the DBPR public-records page and re-run; do not spoof browser headers) / browser export into `data/dbpr/sirs` then `npm run refresh:dbpr-sirs`
- Upstream fetches share `lib/http/user-agent.shared.mjs` / `lib/http/user-agent.ts` (`florida-property-due-diligence/0.1 (+repo URL)`) — honest product identity, never a forged browser UA
- Matching: house number + street-core tokens (directional + street name + type; trailing city ignored). Directionals and street names must agree when present — blocks false hits like `100 SE 2nd St` → Romont Gardens on `NW 204th`. Ambiguous multi-project addresses → `unknown`. SIRS prefers project number when present, else name/city (phase tokens required). Empty SIRS snapshots stay `unknown` (never treated as “not filed”). Wording for absence: “not found in the DBPR database” — never “non-compliant”.

## Milestone due-date estimate (PR 4)

- Pure rules: `lib/rules/milestone.ts` (Fla. Stat. §553.899)
- Uses DOR year built and/or DBPR declaration year as an occupancy-year **proxy** (not a verified certificate of occupancy)
- Applies the statewide 30-year rule + 2022–2025 transition deadlines; notes the optional local 25-year rule
- Story gate: uses `resolveStories` (≥3 when SIRS found / exact floors when submitted); otherwise conditional “if three or more habitable stories…” wording
- Never claims an inspection was or was not performed
- Finding value stays short (headline · compact caveats); Hold reasons use one short milestone line — no duplicate “remains unknown” when severity is already watch

## Association standing / Sunbiz (PR 5)

- Snapshot: local gitignored `data/sunbiz/entities.json` — active Florida nonprofit corporations from the DOS quarterly `npcordata.zip`, filtered to names that match DBPR managing-entity **or condo project** names (~17k+ rows; officers omitted). Not committed.
- Provider: `lib/providers/sunbiz/standing.ts` — matches managing-entity / condo names (ASSN/ASSOC/ASN ↔ ASSOCIATION; CONDOS ↔ CONDO)
- Pure mapper: `lib/rules/sunbiz-findings.ts` → `association_standing`
- Refresh: `npm run refresh:sunbiz` (SFTP `sftp.floridados.gov`; set `SUNBIZ_SFTP_USER` / `SUNBIZ_SFTP_PASS` or use DOS-published public defaults; or `--zip` for a local copy)
- Quarterly extracts are **active-only**. Absence → `not_found` with watch severity and a search.sunbiz.org link (may be inactive, renamed, or not a nonprofit) — never “non-compliant”
- Live `search.sunbiz.org` HTML is Cloudflare-gated; prefer the quarterly dump over scraping

## Flood / FEMA + OpenFEMA (PR 6)

- Provider: `lib/providers/flood.ts` — FEMA NFHL point-in-polygon zone + SFHA flag; OpenFEMA `NfipCommunityStatusBook` for NFIP participation / CRS class / discounts (soft-fail)
- Pure mapper: `lib/rules/flood-findings.ts` → `flood_zone` (plain-language zone note; VE → red_flag, SFHA/A-zones → watch)
- Reuses `lib/fema.ts` + `floodZoneNote` from `lib/glossaries.ts`
- Missing NFHL data stays `unknown` / `not_found` — never treated as “no flood risk”
- Attribution module: `lib/report/attribution.ts` — exact OpenFEMA notice, Census notice beside geocoder-derived data, and `Source: FEMA National Flood Hazard Layer` plus FIRM panel effective date (or unknown). Shown on the site footer, report page, PDF, CSV, screening JSON helper, and `/api/check`. Census Data API terms applicability to the geocoder remains unconfirmed. No FEMA, DHS, FDEM, or State of Florida logos or seals.

## Reproducibility / audit trail (GH #80)

- Every `Report` carries `reportId`, `audit` (`rulesVersion`, DBPR/Sunbiz snapshot dates, `contentHash`, `generatedAt`), and `whyOutcome` triggers
- Pure helpers: `lib/report/audit-trail.ts` — same address + findings + snapshots → same hash/ID (generatedAt excluded from the hash)
- `evaluateScreeningOutcome` emits structured `triggers` (`ruleId` + optional finding) for the Why this outcome panel
- Shown on `/report` and in the PDF under outcome

## Evidence panel (GH #81)

- Each `Finding` may carry `matchMethod` + `matchConfidence` (`high` / `medium` / `low`)
- Pure guard: `lib/rules/evidence.ts` — **low confidence never stays `found`** (downgrades to `unknown` / needs confirmation)
- Providers/mappers set match metadata (street address, project number, name, point-in-polygon, manual assist, etc.)
- UI: finding rows show source, URL, retrievedAt, match method, and confidence; PDF mirrors the same evidence lines

## Low-confidence attention (GH #82)

- `isAttentionFinding` / `buildScanSummary` include `matchConfidence: "low"` so confirmation work is not buried in category lists
- Outcome count line surfaces “needs confirmation”; attention list + PDF mark those rows
- Soft info-severity assist findings (e.g. document-request) still appear when confidence is low

## Snapshot freshness (GH #83)

- Pure helper: `lib/report/snapshot-freshness.ts` — missing / unparsable / stale local extracts (DBPR condo 21d, SIRS 45d, Sunbiz 120d)
- Never implies snapshots are current when dates are absent
- Audit trail UI + PDF list freshness alerts under Snapshots
- Scoring gate: `applySnapshotFreshnessGate` — missing/stale extracts **cannot** yield Continue (`hold_stale_snapshots`); Pass is preserved with a note

## Table / CSV evidence + audit (GH #84)

- Export rows include `matchConfidence` + `matchMethod`; table UI shows a Confidence column
- CSV header comments include report ID, rules version, content hash, and snapshot dates
- Unknown / not found / request rows stay explicit — never clearance

## Geocode match confirmation (GH #85)

- `Report.geocode` stores query vs Census-matched address + provenance
- Pure helper: `lib/report/geocode-match.ts` — soft compare; confirmation copy never claims title/survey verification
- Shown under the report address (UI + PDF); highlights when the entered string differs from the match

## Copy report ID (GH #86)

- Pure helper: `lib/report/copy-report-id.ts` — clipboard text with report ID, address, rules version, content hash
- Audit trail **Copy ID** button (device clipboard; print-hidden) — provenance for notes/tickets, not a live re-run link

## Compare audit + confidence (GH #87)

- Compare side summaries include `reportId` and `lowConfidenceCount`
- Compare table rows for Report ID and Needs confirmation; low-confidence finding cells append “needs confirmation”
- UI side headers show report ID + confirmation count

## Compare CSV export (GH #88)

- Pure helper: `lib/report/compare-export.ts` — Excel CSV of compare rows with both sides’ report IDs, rules versions, content hashes, snapshots, and needs-confirmation counts
- `differs` column flags mismatches; unknown / not found stay explicit (never clearance)
- Compare UI: **Download CSV (Excel)** beside Copy compare link

## Compare snapshot freshness (GH #89)

- Compare side summaries reuse `snapshotFreshnessAlerts` — missing / stale DBPR / Sunbiz extracts listed per side
- Compare table **Snapshot alerts** metric; CSV header includes alert counts
- Side headers surface alert details — never imply extracts are current when dates are absent or stale

## Copy compare report IDs (GH #90)

- Pure helper: `lib/report/copy-compare-ids.ts` — clipboard text with both sides’ report IDs, outcomes, rules versions, and content hashes
- Compare UI **Copy report IDs** (device clipboard; print-hidden) — provenance for notes/tickets, not a live re-run link

## Compare geocode match (GH #91)

- Compare side summaries reuse `geocodeConfirmationLines` — query vs Census match never claimed as title/survey verified
- Compare table **Geocode match** metric; CSV header includes match labels
- Side headers show confirmation lines (or unknown when geocode is absent)

## Compare needs-attention (GH #92)

- Compare side headers list `attentionLabels` (watches, red flags, low confidence, material not-found) so confirmation work is not buried
- Compare table **Needs attention** metric; CSV header includes attention counts
- Caps the visible list at five labels with a pointer to the full report

## Compare rules version (GH #93)

- Compare table **Rules version** metric; side headers show each side’s rules version
- Pure helper `compareRulesVersionMismatchNote` — banner when versions differ so outcome deltas are not treated as property deltas until both re-run

## Compare differs-only filter (GH #94)

- Pure helpers `filterCompareRows` / `countCompareDiffers`
- Compare table checkbox **Differs only** — matching rows stay available when off; equal never means safe
- Empty state reminds reviewers to open each full report when nothing differs

## Compare content hash (GH #95)

- Compare table **Content hash** metric (short display via `shortenContentHash`); side headers show the truncated hash
- Full hashes remain in CSV / Copy report IDs — short form is for scanability only

## Print-friendly compare (GH #96)

- Pure helpers `buildComparePrintHeadline` / `buildComparePrintProvenance` for the paper masthead
- Compare **Print** button; form, nav, and action toolbar are `print-hide`
- `beforeprint` clears the differs-only filter so matching rows still appear on paper (equal never means safe)

## Evacuation zone + wind design (GH #78)

- Soft lookups (12s, **outside** the core 45s deadline, same isolation pattern as env GIS): `lookupEvacuationZone` (FDEM Know Your Zone) + `lookupWindDesign` (FBC HVHZ / ASCE 7-22 Cat II contours)
- Attribute + map polygon share one Know Your Zone FeatureServer query (in-flight dedupe)
- Pure mappers: `lib/rules/evac-findings.ts` → `evacuation_zone` (flood category); `lib/rules/wind-findings.ts` → `wind_design` (structure)
- Wind `sourceUrl` is the FGDL / ASCE 7-22 Cat II FeatureServer used by the lookup
- Single-finding merges go through `lib/rules/merge-finding.ts`
- In-zone / HVHZ / wind-borne debris → `watch` (checklist prompts); soft unknowns — do **not** alone force Hold
- Outside a mapped evac polygon is a real `found` answer — never invents “safe from storms”
- Compare table includes both keys; map still uses the existing evac polygon overlay
- Slow / hanging storm services cannot abort `/report` or PDF export

## Litigation manual-assist (PR 7)

- Provider: `lib/providers/litigation/assist.ts` — curated Florida county clerk civil-search links + statewide Florida Courts / Civitek OCRS
- Pure mapper: `lib/rules/litigation-findings.ts` → `litigation` (always `unknown` + watch; never “no cases found”)
- Uses DBPR managing-entity name as the suggested search party; UI renders `Finding.links`
- Clerk portals are captcha / registration gated — **no docket scraping**

## Document-request assist — assessments / dues / insurance (PR 39)

- Provider: `lib/providers/documents/assist.ts` — guidance + DBPR / Ch. 718 links for `special_assessment`, `association_dues`, `master_insurance`
- Pure mapper: `lib/rules/document-findings.ts` — always `unknown` (never invents amounts or a master policy from silence)
- Wired in `lib/report/build-parcel-report.ts` after litigation assist; replaces “Not yet queried” skeleton stubs on live lookups

## Document-request checklist (PR 8)

- Pure rules: `lib/rules/checklist.ts` → `Report.checklist`
- Derived only from `Finding` status/severity (plus condo baseline when DBPR/parcel indicates a condo)
- Never invents “cleared” / “no documents needed”
- UI: [`/report`](./app/report/page.tsx) checklist section lists label + reason; optional device-local “requested” marks (`localStorage`) — never clearance

## Continue / hold / pass rules (PR 9)

- Pure rules: `lib/rules/outcome.ts` → `Report.outcome` + `outcomeReasons`
- **pass** on any `red_flag` (e.g. inactive Sunbiz, VE flood)
- **hold** on material watches/gaps (SFHA flood, missing flood/identity/standing, SIRS not found for condos, hard unknowns)
- **continue** only when gates pass; soft unknowns (dues, insurance, litigation assist, etc.) stay on the checklist
- Missing evidence is never treated as safe; “No screened issues found in checked sources. Not a clearance.” is not a clean bill of health
- Hold reasons no longer start with `Hold:`; they start with “Needs document review:”
- Milestone calendar dates stay labelled `Estimate` in the finding value on the UI, PDF, CSV, and JSON report
- Snapshot tests cover that wording on UI copy, PDF text, CSV, and JSON

## Guardrails and hardening (PR 10)

- Address input: `lib/guardrails/address.ts` — trim + max 200 chars (shared by `/report` and `/api/check`)
- Florida-only gate: `lib/guardrails/florida.ts` — matched address + lat/lon must look like Florida before scoring
- Soft provider isolation: parcel / DBPR / SIRS / flood / Sunbiz failures leave findings `unknown` (never safe) and surface as warnings
- Wall-clock deadline: `lib/guardrails/deadline.ts` (45s default) around **core** report assembly (env GIS is outside that race; see below)
- Best-effort rate limit: 30 screening lookups / minute / client IP on `/report`
- Response headers: `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`; `poweredByHeader` off
- `public/robots.txt` disallows crawling parameterized `/report?*` URLs

## PDF export (PR 11)

- Renderer: `lib/report/render-pdf.ts` (pdf-lib) — scan-friendly outcome (short reasons + counts), Needs attention, checklist, optional map snapshot, findings by category, shared disclaimer
- API: `GET /api/report/pdf?address=...` — runs the same Florida-gated report builder, returns `application/pdf` (`includeMap: true`)
- UI: **Download PDF**, **Print**, and **Copy link** on [`/report`](./app/report/page.tsx) after a successful lookup (share URL is `/report?address=…` only). Print uses browser print CSS (hides chrome / map / device widgets; expands environmental context).
- Table tab: spreadsheet-friendly findings + checklist rows; **Download CSV (Excel)** (UTF-8 BOM, no extra deps)
- Rate-limited separately (20 / minute / client IP); fail-closed on invalid / out-of-state addresses

## Validation run on real buildings (PR 12)

- Cases: `lib/report/validation-cases.ts` — Murano Grande, Pinellas coastal, Orlando inland, St. Augustine Beach, ambiguous Camelot address, downtown Miami control, out-of-state NY
- Runner: `lib/report/validation-run.ts` — soft structural expectations (outcome band, key finding statuses, checklist present); never treats missing data as safe
- Command: `npm run validate:screening` (sets `VALIDATION_WRITE=1`; skipped in default `npm test`)
- Snapshot: [`data/validation/latest.md`](./data/validation/latest.md) + `latest.json` from the last green run (7/7 passed; Europe/Dublin ~12:23 PM after device-data + document-assist stack). Summary now includes assessments / dues / master insurance assist findings.

Latest run outcomes were all **Hold** for in-state screens (SFHA watches and/or hard unknowns such as milestone/story count) — consistent with “Continue is not the default.” NY failed closed on the Florida-only gate.

## Environmental context (PR 13)

- Category: `environmental` on `Finding` — shown collapsed under [`/report`](./app/report/page.tsx)
- Soft-fail lookups reuse legacy modules: contamination, tanks, wetlands, sinkhole, CCCL
- Pure mappers: `lib/rules/environmental-findings.ts`
- Supplemental only: env unknowns are soft; watches do **not** alone force Hold/Pass (still may add checklist items)
- Full GIS stack remains on `/`

### Env isolation follow-up

- Core screening (geocode → parcel → condo → SIRS → flood → Sunbiz → outcome) uses the **45s** wall-clock deadline alone
- Environmental GIS runs **outside** that race: started after geocode, `Promise.allSettled`, **12s per lookup**
- Failure or timeout always emits a Finding with `status: unknown`, severity `info`, and value `Not checked - data unavailable (…)`, plus a warning — never omit the layer and never treat it as safe
- Slow FDEP/NWI services cannot abort `/report` or PDF export

## Report map (PR 14)

- Client-only Leaflet map on [`/report`](./app/report/page.tsx) (pin at geocode + optional FEMA flood-zone polygon)
- Soft NFHL geometry fetch: `lookupFloodZonePolygon` in `lib/fema.ts` — failures leave `floodZoneGeometry: null` and never abort the report
- Tile URL / attribution: `NEXT_PUBLIC_MAP_TILE_URL` and `NEXT_PUBLIC_MAP_ATTRIBUTION` (see `.env.example`; defaults to Esri World Street Map — OSM is often blocked by privacy extensions)
- Zoom / pan only; map render failures show a short fallback so findings and outcome still render
- Illustrative only — not a flood determination; FEMA attribution / non-endorsement still apply via the report footer

## Parcel boundary on map (PR 15)

- Soft DOR cadastral polygon: `lookupParcelPolygon` in `lib/providers/parcel.ts` (same point + offset probes as building facts; `returnZ/M=false`)
- Shared Esri → GeoJSON helper: `lib/map/esri-geojson.ts`
- Report field: `parcelGeometry` — teal outline on the map; failures stay `null` and never abort the report
- Map frames to the parcel when present (tighter than the flood zone)

## Map layer toggles (PR 16)

- Soft overlays: `lookupEvacuationZonePolygon` (`lib/evac.ts`) and `lookupWetlandPolygon` (`lib/wetlands.ts` — nearest NWI within 0.5 mi)
- Report fields: `evacZoneGeometry`, `wetlandGeometry` (null on failure; never abort the report)
- Client checkboxes on `/report` map: Parcel + Flood on by default; Evac + Wetlands off until toggled
- Framing stays on parcel/flood so large zone polygons do not yank the view

## PDF map snapshot (PR 17)

- Soft Esri World Street Map export for a local bbox (`lib/map/static-basemap.ts` + `computeMapBbox`)
- `buildMapSnapshot` / `renderReportPdf({ includeMap: true })` embeds basemap + parcel/flood outlines + pin
- PDF export API enables the map; basemap failures skip the section (report PDF still downloads)
- Illustrative only — same disclaimers as the on-page map

## Legacy GIS property check

The original address → multi-layer GIS scan remains at `/`. It still includes FEMA flood, Florida DOR parcel, evacuation, wind, contamination, sinkhole, wetlands, CCCL, storm surge, land use, sea level rise, conservation lands, OFW, ERP, tanks, hazwaste, ICR, impaired waters, UIC, WAFR, PWS, aquatic preserves, septic, BMAP, mitigation banks, NNC, aquifer DRASTIC, ARMS, and Clean Marinas / CVA pumpouts.

### What the GIS check does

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

Open [http://localhost:3000](http://localhost:3000) for condo screening (report opens at `/report`). Full GIS layers: [http://localhost:3000/gis](http://localhost:3000/gis).

## API

`POST /api/check` (used by `/gis`)

```json
{ "address": "100 SE 2nd St, Miami, FL" }
```

Success response includes flood fields plus optional `parcel`, `evacuation`, `wind`, `contamination`, `sinkhole`, `wetlands`, `cccl`, `surge`, `landUse`, `seaLevelRise`, `conservation`, `ofw`, `erp`, `tanks`, `hazwaste`, `icr`, `impaired`, `uic`, `wafr`, `pws`, `aquatic`, `septic`, `bmap`, `mitigation`, `nnc`, `aquifer`, `arms`, and `cleanMarina` objects (each with a matching `*Error` string when the soft lookup fails).

## Tests

```bash
npm test
npm run typecheck
npm run lint
```

Vitest covers a known Florida address (live Census + FEMA + DOR + FDEM + wind + FDEP + FGS + NWI + CCCL + surge + FLUCCS + SLR + conservation lands + OFW + ERP + STCM tanks + CHAZ + ICR + impaired waters + UIC + WAFR wastewater + PWS + aquatic preserves + septic systems + BMAP / restoration plans + mitigation banks + NNC + aquifer DRASTIC + ARMS air quality + Clean Marinas / CVA pumpouts) and an invalid address.

**CI:** GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, unit tests, and lint on pushes/PRs to `main`. With `CI=true`, Vitest skips live ArcGIS/FDEP/FEMA suites; run those locally with `npm test` (unset CI) or `npm run test:live`. Live `npm run validate:screening` stays opt-in (network + ~20–60s).

## Disclaimer

Informational only, not legal, financial or insurance advice. Uses FEMA NFHL, Florida DOR cadastral, FDEM Know Your Zone and storm surge zones, FBC/ASCE 7-22 wind contours, FDEP cleanup/brownfield, CCCL, FLUCCS land-use, FL-SOLARIS conservation / state lands, Outstanding Florida Waters, Environmental Resource Permit, STCM storage-tank, CHAZ hazardous-waste, Institutional Controls Registry, Impaired Waters, Underground Injection Control, WAFR wastewater / NPDES stormwater, Public Water Supply (PWS / LSLI), Aquatic Preserves / public beach access, septic-system inventory, Statewide BMAP / alternative restoration plan, Mitigation Banks, Numeric Nutrient Criteria (NNC), Aquifer DRASTIC, Air Resource Management (ARMS) / current air-quality data, and Clean Marinas / Clean Vessel Act pumpouts, Florida Geological Survey subsidence / sinkhole-type data, USFWS National Wetlands Inventory, and NOAA sea level rise screening data; not endorsed by FEMA, FDOR, FDEM, the Florida Building Commission, FDEP, FGS, USFWS, or NOAA. Verify with a licensed professional.
