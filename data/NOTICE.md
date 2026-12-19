# Local snapshot extracts — redistribution notice

**Technical notice only — not legal advice.**

The condo screener can read **raw upstream extracts** from local paths so a
screening can run offline. Those raw files are **not committed** to this
public repository and are **not served** by any public route or export.

| Local path (gitignored) | Upstream (see also `lib/compliance/source-register.ts`) |
| --- | --- |
| `data/dbpr/condo/*.csv` | Florida DBPR condominium regional CSVs |
| `data/dbpr/sirs/*.json` | Florida DBPR SIRS reporting list exports (JSON only; intermediate `*.raw.csv` also gitignored) |
| `data/sunbiz/entities.json` | Florida DOS Sunbiz quarterly nonprofit dump (filtered) |

Manifests and meta files under `data/dbpr/` and `data/sunbiz/` may stay in
git. They are dates and file lists, not the raw extracts.

## What this repo does **not** claim

- It does **not** assert a licence, public-domain status, or commercial-redistribution
  right for these extracts.
- `commercialUse` in the source register remains **`unknown`** until counsel verifies
  each feed’s terms.
- Earlier commits in public git history still contain copies of these extracts.
  Removing them from the current tree does not erase that history.
- Absence of the raw files from the current tree is **not** a clearance to
  re-host, sell, or bulk-republish them.

## Operators

- Place refreshed extracts at the local paths above. If a file is missing,
  the matching finding stays `unknown` — missing data is never treated as safe.
- Prefer official refresh scripts / manual portal downloads over inventing access
  workarounds (no browser User-Agent spoofing).
- This repo has no private object store configured. Do not commit the raw
  extracts back into git.
- Before shipping a product that redistributes these files (or substantial copies),
  have counsel review the matching source-register rows.
