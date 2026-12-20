"""Run BillGuard's real image pipeline on sample bills and record the output as JSON.

Feeds the Systems Lab BillGuard experiment (src/data/billguardSnapshots.json, public/lab/billguard/).
Nothing here is hand-written: every line item, flag and timing comes from BillGuard's own
check_bill_image() run on the synthetic sample bills in its eval/ folder.

Usage (Python 3.11, BillGuard's backend installed with `pip install -e backend`):
    python scripts/lab/capture_billguard.py <path to BillGuard checkout> \
        src/data/billguardSnapshots.json public/lab/billguard
"""

import dataclasses
import json
import platform
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path

repo = Path(sys.argv[1]).resolve()
out_json = Path(sys.argv[2])
png_dir = Path(sys.argv[3])
sys.path.insert(0, str(repo / "backend"))
sys.path.insert(0, str(repo))

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from eval.run_eval import _build_fixture_db  # noqa: E402
from pipeline.cli import check_bill_image  # noqa: E402
from pipeline.matching.matcher import DrugIndex  # noqa: E402

SAMPLES = ["001", "004", "007", "013", "016"]


def plain(v):
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    if dataclasses.is_dataclass(v):
        return {k: plain(x) for k, x in dataclasses.asdict(v).items()}
    if isinstance(v, dict):
        return {str(k): plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [plain(x) for x in v]
    return v


commit = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
tmp = Path(tempfile.mkdtemp())
db = _build_fixture_db(repo / "backend/tests/fixtures/reference_subset", tmp)
engine = create_engine(f"sqlite:///{db}")
Session = sessionmaker(bind=engine)

png_dir.mkdir(parents=True, exist_ok=True)
bills = []
with Session() as session:
    index = DrugIndex.from_session(session)
    for sid in SAMPLES:
        gt = json.loads((repo / f"eval/sample_bills/bill_{sid}.json").read_text())
        img = repo / f"eval/sample_bills/bill_{sid}.png"
        t0 = time.perf_counter()
        extraction, items, flags, total = check_bill_image(img, session, index=index)
        ms = round((time.perf_counter() - t0) * 1000)
        shutil.copy(img, png_dir / f"bill_{sid}.png")
        bills.append(
            {
                "id": sid,
                "scenario": gt["scenario"],
                "planted_errors": gt["planted_errors"],
                "ground_truth": {k: gt[k] for k in ("bill_no", "bill_date", "shop_name", "bill_total", "items")},
                "image": f"bill_{sid}.png",
                "pipeline_ms": ms,
                "extracted_items": [plain(i) for i in items],
                "unparsed_lines": len(extraction.unparsed_lines),
                "flags": [plain(f) for f in flags],
                "total_possible_overcharge": str(total),
            }
        )
        print(sid, gt["scenario"], ms, "ms", [f.check for f in flags], total, flush=True)

KEEP_EVIDENCE = ("formula", "values_compared", "source", "source_version", "order_no", "mrp_source", "bill_line_text")


def trim(b):
    gt = b["ground_truth"]
    return {
        "id": b["id"],
        "scenario": b["scenario"],
        "planted_errors": b["planted_errors"],
        "shop_name": gt["shop_name"],
        "bill_no": gt["bill_no"],
        "bill_date": gt["bill_date"],
        "bill_total": gt["bill_total"],
        "image": "lab/billguard/" + b["image"],
        "pipeline_ms": b["pipeline_ms"],
        "unparsed_lines": b["unparsed_lines"],
        "items": [
            {
                "line_no": i["line_no"],
                "name": i["name"],
                "qty": i["qty"],
                "unit_price": i["unit_price"],
                "amount": i["amount"],
                "mrp": i["mrp"],
                "mrp_source": i["mrp_source"],
                "ocr_confidence": round(i["ocr_confidence"], 3),
                "match_score": (i["match"] or {}).get("match_score"),
            }
            for i in b["extracted_items"]
        ],
        "flags": [
            {
                "check": f["check"],
                "severity": f["severity"],
                "line_no": f["line_no"],
                "amount": f["amount"],
                "message": f["message"],
                "evidence": {k: v for k, v in f["evidence"].items() if k in KEEP_EVIDENCE},
            }
            for f in b["flags"]
        ],
        "total_possible_overcharge": b["total_possible_overcharge"],
    }


out_json.write_text(
    json.dumps(
        {
            "recorded_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "source_commit": commit,
            "environment": f"CPU only, Python {platform.python_version()}, Linux",
            "reference_data": "backend/tests/fixtures/reference_subset (NPPA ceiling prices + Indian Medicine Dataset subset)",
            "pipeline": "OCR (RapidOCR, one reader) -> line extraction -> drug matching -> rules engine",
            "bills": [trim(b) for b in bills],
        },
        indent=2,
        ensure_ascii=False,
    )
    + "\n"
)
