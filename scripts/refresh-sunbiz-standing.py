#!/usr/bin/env python3
"""
Refresh data/sunbiz standing snapshot from Florida DOS quarterly nonprofit data.

Downloads doc/quarterly/Non-Profit/npcordata.zip from sftp.floridados.gov
(public credentials published by DOS), parses fixed-width 1440-char records,
and keeps entities whose normalized names match DBPR condo managing entities.

Usage:
  python3 scripts/refresh-sunbiz-standing.py
  python3 scripts/refresh-sunbiz-standing.py --zip /path/to/npcordata.zip

Requires: paramiko (pip install paramiko) unless --zip is provided.
Officer / registered-agent personal names are never written to the snapshot.
"""

from __future__ import annotations

import argparse
import csv
import glob
import json
import os
import re
import sys
import tempfile
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
OUT_DIR = REPO / "data" / "sunbiz"
DBPR_GLOB = str(REPO / "data" / "dbpr" / "condo" / "*.csv")

SFTP_HOST = "sftp.floridados.gov"
# DOS publishes a public SFTP account for data downloads. Prefer env vars so the
# password is not the only copy in process memory from source; defaults match
# the historically published Public / PubAccess1845! pair (verify on DOS site).
SFTP_USER = os.environ.get("SUNBIZ_SFTP_USER", "Public")
SFTP_PASS = os.environ.get("SUNBIZ_SFTP_PASS", "PubAccess1845!")
SFTP_REMOTE = "doc/quarterly/Non-Profit/npcordata.zip"

STOP = re.compile(
    r"\b(A|AN|THE|CONDO|CONDOS|CONDOMINIUM|ASSN|ASSOC|ASOC|ASN|ASSOCIATION|"
    r"INC|INCORPORATED|CO|COMPANY)\b"
)


def normalize_name(name: str) -> str:
    s = name.upper()
    s = re.sub(r"[^A-Z0-9]+", " ", s)
    s = STOP.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def parse_mmddyyyy(raw: str) -> str | None:
    s = (raw or "").strip()
    if len(s) == 8 and s.isdigit():
        return f"{s[4:8]}-{s[0:2]}-{s[2:4]}"
    return None


def parse_report(year: str, date: str) -> dict | None:
    y = (year or "").strip()
    if not y.isdigit():
        return None
    return {"year": int(y), "filed": parse_mmddyyyy(date)}


def load_dbpr_norm_keys() -> dict[str, str]:
    """Norm keys from managing-entity names and condo project names.

    Project names catch associations that file under the project-style
    legal name while DBPR's managing-entity string uses ASN / shorthand.
    """
    keys: dict[str, str] = {}
    for path in glob.glob(DBPR_GLOB):
        with open(path, newline="", encoding="utf-8", errors="replace") as fh:
            reader = csv.DictReader(fh)
            for row in reader:
                for col in ("Managing Entity Name", "Condo Name"):
                    name = (row.get(col) or "").strip()
                    if not name:
                        continue
                    key = normalize_name(name)
                    if key:
                        keys.setdefault(key, name)
    return keys


def download_zip(dest: Path) -> None:
    try:
        import paramiko
    except ImportError as exc:
        raise SystemExit(
            "paramiko is required to download from SFTP "
            "(pip install paramiko), or pass --zip PATH"
        ) from exc

    transport = paramiko.Transport((SFTP_HOST, 22))
    transport.connect(username=SFTP_USER, password=SFTP_PASS)
    sftp = paramiko.SFTPClient.from_transport(transport)
    assert sftp is not None
    print(f"Downloading {SFTP_REMOTE} …")
    sftp.get(SFTP_REMOTE, str(dest))
    sftp.close()
    transport.close()
    print(f"Saved {dest} ({dest.stat().st_size} bytes)")


def iter_npcordata_lines(zip_path: Path):
    with zipfile.ZipFile(zip_path) as zf:
        names = sorted(
            n for n in zf.namelist() if n.lower().endswith(".txt")
        )
        if not names:
            raise SystemExit(f"No .txt members in {zip_path}")
        quarterly_as_of = None
        for info in zf.infolist():
            if info.filename.lower().endswith(".txt") and info.date_time:
                dt = datetime(*info.date_time[:6], tzinfo=timezone.utc)
                stamp = dt.strftime("%Y-%m-%d")
                if quarterly_as_of is None or stamp > quarterly_as_of:
                    quarterly_as_of = stamp
        for name in names:
            with zf.open(name) as fh:
                for raw in fh:
                    yield raw.decode("latin1", errors="replace").rstrip("\r\n"), quarterly_as_of


def build_entities(zip_path: Path, ma_keys: dict[str, str]):
    entities = []
    seen_docs: set[str] = set()
    covered: set[str] = set()
    quarterly_as_of = None

    for line, as_of in iter_npcordata_lines(zip_path):
        if as_of and (quarterly_as_of is None or as_of > quarterly_as_of):
            quarterly_as_of = as_of
        if len(line) < 537:
            continue
        rec = line.ljust(1440)
        doc = rec[0:12].strip()
        name = rec[12:204].strip()
        status = rec[204:205].strip()
        ftype = rec[205:220].strip()
        if ftype not in ("DOMNP", "FORNP", "NPREG"):
            continue
        key = normalize_name(name)
        if key not in ma_keys:
            continue
        if doc in seen_docs:
            continue
        seen_docs.add(doc)
        covered.add(key)

        reports = []
        for parsed in (
            parse_report(rec[505:509], rec[510:518]),
            parse_report(rec[518:522], rec[523:531]),
            parse_report(rec[531:535], rec[536:544]),
        ):
            if parsed:
                reports.append(parsed)
        seen_years: set[int] = set()
        uniq = []
        for r in reports:
            if r["year"] in seen_years:
                continue
            seen_years.add(r["year"])
            uniq.append(r)

        status_label = (
            "ACTIVE"
            if status == "A"
            else ("INACTIVE" if status == "I" else (status or "UNKNOWN"))
        )
        entities.append(
            {
                "documentNumber": doc,
                "entityName": name,
                "status": status_label,
                "filingType": ftype,
                "fileDate": parse_mmddyyyy(rec[472:480]),
                "lastTransactionDate": parse_mmddyyyy(rec[495:503]),
                "annualReports": uniq,
            }
        )

    entities.sort(key=lambda e: e["entityName"])
    return entities, covered, quarterly_as_of


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--zip",
        type=Path,
        help="Existing npcordata.zip (skip SFTP download)",
    )
    args = parser.parse_args()

    ma_keys = load_dbpr_norm_keys()
    if not ma_keys:
        print("No DBPR managing entity names found under data/dbpr/condo", file=sys.stderr)
        return 1
    print(f"DBPR managing-entity norm keys: {len(ma_keys)}")

    if args.zip:
        zip_path = args.zip
        if not zip_path.is_file():
            print(f"Missing zip: {zip_path}", file=sys.stderr)
            return 1
    else:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="sunbiz-") as tmp:
            zip_path = Path(tmp) / "npcordata.zip"
            download_zip(zip_path)
            return write_snapshot(zip_path, ma_keys)

    return write_snapshot(zip_path, ma_keys)


def write_snapshot(zip_path: Path, ma_keys: dict[str, str]) -> int:
    entities, covered, quarterly_as_of = build_entities(zip_path, ma_keys)
    retrieved_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    note = (
        "Active nonprofit corporations from npcordata.zip, filtered to names "
        "matching DBPR condo managing-entity or condo project names. "
        "Quarterly extracts are active-only; officers are omitted."
    )
    payload = {
        "source": "Florida Division of Corporations (Sunbiz) quarterly nonprofit corporate data",
        "sourceUrl": "https://search.sunbiz.org/",
        "dataDownloadUrl": "https://dos.fl.gov/sunbiz/other-services/data-downloads/",
        "retrievedAt": retrieved_at,
        "quarterlyAsOf": quarterly_as_of,
        "note": note,
        "entityCount": len(entities),
        "dbprManagingEntityNormKeys": len(ma_keys),
        "dbprNormKeysCovered": len(covered),
        "entities": entities,
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    entities_path = OUT_DIR / "entities.json"
    entities_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    meta = {
        "source": payload["source"],
        "sourceUrl": payload["sourceUrl"],
        "retrievedAt": retrieved_at,
        "quarterlyAsOf": quarterly_as_of,
        "entityCount": len(entities),
        "dbprNormKeysCovered": len(covered),
        "dbprManagingEntityNormKeys": len(ma_keys),
        "note": note,
    }
    (OUT_DIR / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    coverage = 100.0 * len(covered) / max(len(ma_keys), 1)
    print(
        f"Wrote {len(entities)} entities "
        f"({coverage:.1f}% of DBPR norm keys) → {entities_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
