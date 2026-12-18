# Local snapshot extracts — redistribution notice

**Technical notice only — not legal advice.**

This tree holds **raw upstream extracts** used so the condo screener can run offline
(DBPR condo CSVs, DBPR SIRS JSON/CSV exports, filtered Sunbiz nonprofit entities).

| Path | Upstream (see also `lib/compliance/source-register.ts`) |
| --- | --- |
| `data/dbpr/condo/` | Florida DBPR condominium regional CSVs |
| `data/dbpr/sirs/` | Florida DBPR SIRS reporting list exports (JSON only; intermediate `*.raw.csv` not committed) |
| `data/sunbiz/` | Florida DOS Sunbiz quarterly nonprofit dump (filtered) |

## What this repo does **not** claim

- It does **not** assert a licence, public-domain status, or commercial-redistribution
  right for these files.
- `commercialUse` in the source register remains **`unknown`** until counsel verifies
  each feed’s terms.
- Presence in git is for **running and testing this screener**, not a clearance to
  re-host, sell, or bulk-republish the raw extracts.

## Operators

- Prefer official refresh scripts / manual portal downloads over inventing access
  workarounds (no browser User-Agent spoofing).
- Before shipping a product that redistributes these files (or substantial copies),
  have counsel review the matching source-register rows (`redistribution:
  raw_snapshot_in_repo`).
