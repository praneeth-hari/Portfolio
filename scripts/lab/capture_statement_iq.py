"""Run Bank-Statement-Intelligence's real pipeline on its sample scans and record the output as JSON.

Feeds the Systems Lab "Statement IQ" experiment (src/data/statementSnapshots.json, public/lab/statement-iq/).
Nothing here is hand-written: every field, confidence, review reason and suggestion comes from the
project's own extract_pdf() + review_queue(), and every right/wrong mark from its own align() and
values_equal() against the ground-truth label shipped next to each sample.

Usage (Python 3.11, the project installed with `pip install -e ".[ocr,api]"`):
    python scripts/lab/capture_statement_iq.py <path to Bank-Statement-Intelligence checkout> \\
        src/data/statementSnapshots.json public/lab/statement-iq
"""

import json
import platform
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import pymupdf
from stmtai.api.service import GROUPS, review_queue, statement_json, to_json
from stmtai.evaluate import HEADER_FIELDS, align, evaluate_pair, values_equal
from stmtai.extract.pipeline import extract_pdf
from stmtai.schema import Label

repo = Path(sys.argv[1]).resolve()
out_json = Path(sys.argv[2])
img_dir = Path(sys.argv[3])
img_dir.mkdir(parents=True, exist_ok=True)

SAMPLES = ["modern_zebra_00", "drcr_single_amount_00", "classic_grid_00", "wrapped_two_date_00"]
KIND = "scan_medium"
PAGE_DPI = 110


def slim(field):
    if field is None:
        return None
    keep = ("text", "value", "confidence", "needs_review", "reasons", "suggestion", "suggestion_verified", "bbox")
    return {k: field[k] for k in keep}


commit = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
docs = []
for name in SAMPLES:
    label = Label.model_validate_json((repo / f"samples/{name}.json").read_text())
    pdf = repo / f"samples/{name}__{KIND}.pdf"

    t0 = time.perf_counter()
    ext = extract_pdf(pdf, cache_dir=None)
    ms = round((time.perf_counter() - t0) * 1000)

    view = statement_json(ext)
    queue = review_queue(ext)
    ev = evaluate_pair(label, ext, kind=KIND)

    # right/wrong for every extracted cell, from the project's own alignment and comparison
    truth_rows = label.statement.transactions
    fields = [f for f in ("date", "value_date", "description", "ref", "debit", "credit", "balance")
              if f in label.fields_present]
    correct = {}
    for ti, gi in align(truth_rows, ext.transactions):
        if ti is None or gi is None:
            continue
        for f in fields:
            exp = getattr(truth_rows[ti], f)
            correct[(gi, f)] = {"ok": values_equal(f, exp, ext.transactions[gi].value(f)), "truth": to_json(exp)}
    for f in HEADER_FIELDS:
        exp = getattr(label.statement, f)
        fv = ext.header.get(f)
        correct[(None, f)] = {"ok": values_equal(f, exp, fv.value if fv else None), "truth": to_json(exp)}

    rows = []
    for r in view["transactions"]:
        cells = {}
        for f in fields:
            c = slim(r["fields"].get(f))
            if c is None:
                continue
            mark = correct.get((r["row"], f))
            c["ok"] = mark["ok"] if mark else None
            c["truth"] = mark["truth"] if mark and not mark["ok"] else None
            cells[f] = c
        rows.append({"row": r["row"], "fields": cells})
    header = {}
    for f, c in view["header"].items():
        if f not in HEADER_FIELDS or c is None:
            continue
        c = slim(c)
        mark = correct.get((None, f))
        c["ok"] = mark["ok"] if mark else None
        c["truth"] = mark["truth"] if mark and not mark["ok"] else None
        header[f] = c

    review = []
    for q in queue:
        mark = correct.get((q["row"], q["field"]))
        review.append({k: q[k] for k in ("key", "row", "field", "text", "value", "confidence", "reasons", "suggestion",
                                          "suggestion_verified", "group", "bbox")}
                      | {"ok": mark["ok"] if mark else None, "truth": mark["truth"] if mark else None})

    cells = [c for r in rows for c in r["fields"].values()] + list(header.values())
    wrong = [c for c in cells if c["ok"] is False]
    pages = []
    with pymupdf.open(pdf) as doc:
        for i, page in enumerate(doc):
            img = img_dir / f"{name}_p{i + 1}.webp"
            pix = page.get_pixmap(dpi=PAGE_DPI)
            pix.pil_save(img, format="WEBP", quality=72)
            pages.append({"image": f"lab/statement-iq/{img.name}", "width": page.rect.width,
                          "height": page.rect.height, "px_width": pix.width, "px_height": pix.height})

    docs.append({
        "id": name,
        "layout": label.layout,
        "bank": label.statement.bank_name,
        "pages": pages,
        "pipeline_ms": ms,
        "truth_rows": ev.truth_rows,
        "got_rows": ev.got_rows,
        "matched_rows": ev.matched_rows,
        "reconciles": ev.reconciles,
        "fields_total": len(cells),
        "fields_review": sum(1 for c in cells if c["needs_review"]),
        "fields_wrong": len(wrong),
        "wrong_caught": sum(1 for c in wrong if c["needs_review"]),
        "header": header,
        "rows": rows,
        "review": review,
        "issues": view["issues"],
    })
    print(name, f"{ms} ms", f"rows {ev.matched_rows}/{ev.truth_rows}", f"review {docs[-1]['fields_review']}",
          f"wrong {len(wrong)} caught {docs[-1]['wrong_caught']}", f"reconciles {ev.reconciles}", flush=True)

def compact(v):
    """Round numbers and drop empty values so the site ships a small file."""
    if isinstance(v, dict):
        out = {}
        for k, x in v.items():
            if k in ("x0", "y0", "x1", "y1") and isinstance(x, float):
                x = round(x, 1)
            elif k == "confidence" and isinstance(x, float):
                x = round(x, 3)
            x = compact(x)
            if x is None or x is False or x == [] or x == {}:
                if k not in ("ok", "reconciles"):
                    continue
            out[k] = x
        return out
    if isinstance(v, list):
        return [compact(x) for x in v]
    return v


out_json.write_text(json.dumps(compact({
    "recorded_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    "source_commit": commit,
    "environment": f"CPU only, Python {platform.python_version()}, Linux",
    "kind": KIND,
    "groups": [{k: g[k] for k in ("id", "label", "hint")} for g in GROUPS],
    "docs": docs,
}), separators=(",", ":"), ensure_ascii=False, default=str) + "\n")
