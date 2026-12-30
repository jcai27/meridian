"""
Export an exact JSON snapshot of the live Meridian backend state so the
GitHub Pages static deployment runs with 100% feature and data parity
completely client-side (zero backend server required).
"""

import json
import shutil
from pathlib import Path

import main  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "frontend" / "src" / "lib" / "staticSnapshot.json"
PUBLIC_DATA = ROOT / "frontend" / "public" / "data"
PUBLIC_DATA.mkdir(parents=True, exist_ok=True)


def run():
    # Copy real PDFs, CSV, and CalPERS Excel workbook into frontend/public/data/
    for src in (ROOT / "data").iterdir():
        if src.is_file() and not src.name.startswith("uploaded_"):
            shutil.copy2(src, PUBLIC_DATA / src.name)

    vault_summary = main.list_vault()
    vault_details = {
        doc["doc_id"]: main.get_vault_document(doc["doc_id"])
        for doc in vault_summary["documents"]
    }

    # Generate pristine CalPERS 12-question workspace (before SEC check)
    calpers_workspace = main.ddq_engine.load_sample_calpers()

    # Load all 18 structured track record rows from SQLite
    all_deals_trace = main.math_engine.run_custom_sql("1 = 1")

    snapshot = {
        "vault": vault_summary,
        "vault_details": vault_details,
        "calpers_workspace": calpers_workspace,
        "all_deals": all_deals_trace["rows"],
        "fund_totals": all_deals_trace["fund_totals"],
        "connectors": main.list_connectors(),
        "master_data": main.get_master_data(),
        "pension_packets": main.list_pension_packets()["packets"],
        "scheduled_tasks": main.list_scheduled_tasks(),
    }

    OUT_JSON.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    print(f"Wrote static snapshot: {OUT_JSON} ({OUT_JSON.stat().st_size:,} bytes)")
    print(f"Copied static files to {PUBLIC_DATA}: {len(list(PUBLIC_DATA.iterdir()))} files")


if __name__ == "__main__":
    run()
