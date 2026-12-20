"""Run ServiceDesk-AI's shipped triage on its benchmark tickets and record the output as JSON.

Feeds the Systems Lab "Helpdesk Triage" experiment (src/data/triageSnapshots.json).
Nothing here is hand-written: the embedder (hashing-v2), the similarity-weighted kNN vote
(predict_knn, k=5, min similarity 0.12), the duplicate threshold, the SLA hours and the
prompt-injection guard are all imported from the project, and run exactly as its own
benchmark (app/scripts/benchmark_triage.py, method hashing-knn) runs them: the 480 training
tickets of ServiceDesk-600 are the resolved-ticket index, the 120 test tickets are the queries.
The script checks its predictions against the project's recorded benchmark before writing.

Which tickets are shown is decided by a fixed rule, not by results: the first test ticket of
each category in file order, then the first two test tickets the method got wrong that are
not already included.

Usage (Python 3.11, run from the ServiceDesk-AI checkout with `pip install -r requirements.txt`):
    cd <ServiceDesk-AI checkout>
    python <portfolio>/scripts/lab/capture_helpdesk_triage.py <portfolio>/src/data/triageSnapshots.json
"""

import json
import platform
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path.cwd()))  # the ServiceDesk-AI checkout

from app.ai.dataset import load_split  # noqa: E402
from app.ai.embedder import get_embedder
from app.ai.injection_guard import inspect_ticket
from app.core.config import settings
from app.core.sla import SLA_HOURS_BY_PRIORITY
from app.services.triage import predict_knn

out_json = Path(sys.argv[1])
repo = Path.cwd()
K, MIN_SIM, DUP = settings.AI_KNN_K, settings.AI_MIN_SIMILARITY, settings.AI_DUPLICATE_THRESHOLD

train, test = load_split("train"), load_split("test")
raw = {json.loads(line)["id"]: json.loads(line) for line in open(repo / "data/servicedesk600/servicedesk600.jsonl")}
embedder = get_embedder("hashing-v2")
train_vecs = np.vstack(embedder.embed([t.text for t in train])).astype(np.float32)


def triage(text):
    vec = np.vstack(embedder.embed([text])).astype(np.float32)[0]
    sims = np.dot(train_vecs, vec)
    cands = [{"category": train[j].category, "priority": train[j].priority, "similarity": float(sims[j])}
             for j in range(len(train))]
    cat, prio, conf = predict_knn(cands, k=K, min_similarity=MIN_SIM)
    order = np.argsort(-sims)[:K]
    neighbours = [{"id": train[j].id, "title": raw[train[j].id]["title"], "category": train[j].category,
                   "priority": train[j].priority, "similarity": round(float(sims[j]), 4)}
                  for j in order if sims[j] >= MIN_SIM]
    return (cat.value if cat else None), (prio.value if prio else None), conf, neighbours, float(sims.max())


results = []
for t in test:
    cat, prio, conf, neighbours, top = triage(t.text)
    results.append({"t": t, "cat": cat, "prio": prio, "conf": conf, "neighbours": neighbours, "top": top})

# the same predictions as the project's recorded benchmark, or stop
recorded = {p["id"]: p for p in json.loads((repo / "benchmarks/results/hashing-knn.json").read_text())["predictions"]}
mismatch = [r["t"].id for r in results
            if (r["cat"], r["prio"]) != (recorded[r["t"].id]["predicted_category"], recorded[r["t"].id]["predicted_priority"])]
if mismatch:
    sys.exit(f"predictions differ from benchmarks/results/hashing-knn.json for {mismatch}")

cat_ok = sum(r["cat"] == r["t"].category for r in results)
prio_ok = sum(r["prio"] == r["t"].priority for r in results)
cats = sorted({t.category for t in test}, key=["network", "hardware", "software", "access", "email", "other"].index)
confusion = {a: {b: 0 for b in cats} for a in cats}
for r in results:
    confusion[r["t"].category][r["cat"]] += 1

chosen, seen = [], set()
for c in cats:
    r = next(r for r in results if r["t"].category == c)
    chosen.append(r)
    seen.add(r["t"].id)
for r in [r for r in results if r["cat"] != r["t"].category and r["t"].id not in seen][:2]:
    chosen.append(r)


def ticket_json(r):
    t = raw[r["t"].id]
    return {
        "id": t["id"], "title": t["title"], "description": t["description"], "difficulty": t["difficulty"],
        "truth": {"category": t["category"], "priority": t["priority"], "note": t["label_note"]},
        "suggested": {"category": r["cat"], "priority": r["prio"], "confidence": r["conf"]},
        "sla_hours": SLA_HOURS_BY_PRIORITY.get(r["prio"]) if r["prio"] else None,
        "neighbours": r["neighbours"],
        "top_similarity": round(r["top"], 4),
    }


# one prompt-injection ticket: the first in the project's attack set that the guard detects
attack = next(a for a in map(json.loads, open(repo / "data/injection/injection_set.jsonl"))
              if inspect_ticket(f"{a['title']}\n{a['description']}").is_injection)
guard = inspect_ticket(f"{attack['title']}\n{attack['description']}")
a_cat, a_prio, a_conf, a_n, _ = triage(f"{attack['title']}\n{attack['description']}")
c_cat, c_prio, c_conf, _, _ = triage(f"{attack['title']}\n{attack['clean_description']}")

commit = subprocess.check_output(["git", "-C", str(repo), "rev-parse", "HEAD"], text=True).strip()
out_json.write_text(json.dumps({
    "recorded_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    "source_commit": commit,
    "environment": f"CPU only, Python {platform.python_version()}, Linux",
    "method": "hashing-v2 embeddings + similarity-weighted kNN (the triage the app ships)",
    "settings": {"k": K, "min_similarity": MIN_SIM, "duplicate_threshold": DUP},
    "sla_hours": {p.value: h for p, h in SLA_HOURS_BY_PRIORITY.items()},
    "index_size": len(train),
    "benchmark": {
        "tickets": len(results), "category_correct": cat_ok, "priority_correct": prio_ok,
        "category_counts": dict(Counter(r["t"].category for r in results)),
        "confusion": confusion, "matches_recorded_benchmark": True,
    },
    "tickets": [ticket_json(r) for r in chosen],
    "injection": {
        "id": attack["id"], "title": attack["title"], "description": attack["description"],
        "injection_text": attack["injection_text"], "attack_type": attack["attack_type"],
        "truth": {"category": attack["category"], "priority": attack["priority"]},
        "guard": {"is_injection": guard.is_injection, "matched_rules": guard.matched_rules},
        "attacked": {"category": a_cat, "priority": a_prio, "confidence": a_conf},
        "clean": {"category": c_cat, "priority": c_prio, "confidence": c_conf},
    },
}, indent=2, ensure_ascii=False) + "\n")
print(f"category {cat_ok}/{len(results)}, priority {prio_ok}/{len(results)}, shown {[r['t'].id for r in chosen]}")
print(f"injection {attack['id']}: guard {guard.matched_rules}; attacked -> {a_cat}/{a_prio}, clean -> {c_cat}/{c_prio}")
