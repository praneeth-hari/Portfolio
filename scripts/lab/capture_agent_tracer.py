"""
Capture recorded agent traces for the Systems Lab "Agent Tracer" experiment.

Runs the REAL LangGraph agent from AI-Observability-Platform (scripted mock LLM, no network)
through the REAL OpenTelemetry Collector with the project's own collector/config.yaml, using
the project's own test harness (tests/conftest.py): TLS, bearer-key auth, the transform/redact
processor and resource/enrich. The fake "Langfuse" backend from that harness records what the
collector exports.

Every span is recorded twice:
  before - the span exactly as the agent produced it (an in-memory exporter added to the
           agent's own TracerProvider, next to its real OTLP exporter)
  after  - the same span (matched by span id) as the backend received it, after redaction

Nothing is edited by hand. Run from the AI-Observability-Platform checkout, Python 3.11:

  pip install -r tests/requirements.txt
  OTELCOL_BIN=/path/to/otelcol-contrib (v0.165.0) \
    python /path/to/portfolio/scripts/lab/capture_agent_tracer.py /path/to/portfolio/src/data/agentTraceSnapshots.json
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import requests
import yaml

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT / "tests"))
sys.path.insert(0, str(ROOT / "agent"))

if not os.getenv("OTELCOL_BIN"):
    sys.exit("set OTELCOL_BIN to an otelcol-contrib 0.165.0 binary")
for k in ("REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"):  # trust only the harness's test CA
    os.environ.pop(k, None)

from conftest import AGENT_KEY, HTTP_PORT, Backend, Collector  # noqa: E402

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("agentTraceSnapshots.json")

backend = Backend()
tmp = tempfile.mkdtemp()
collector = Collector(tmp)
collector.start()

# the agent reads these at import time
os.environ["OTEL_EXPORTER_OTLP_ENDPOINT"] = collector.http_url
os.environ["AGENT_API_KEY"] = AGENT_KEY
os.environ["AGENT_CA_CERT"] = collector.ca

import agent as base  # noqa: E402
import langgraph_agent as lg  # noqa: E402
from opentelemetry.sdk.trace.export import SimpleSpanProcessor  # noqa: E402
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter  # noqa: E402

provider, tracer = base.setup_tracer()          # the agent's own setup: BatchSpanProcessor -> collector
memory = InMemorySpanExporter()
provider.add_span_processor(SimpleSpanProcessor(memory))

SCENARIOS = [
    ("clean", "Normal run", "python langgraph_agent.py --mock",
     dict(question="What is 18% of 2450?", fail=False, pii=False)),
    ("pii", "Fake sensitive data", "python langgraph_agent.py --mock --pii",
     dict(question=base.PII_QUESTION, fail=False, pii=True)),
    ("failure", "Tool failure leaking data", "python langgraph_agent.py --mock --pii --fail",
     dict(question=base.PII_QUESTION, fail=True, pii=True)),
]


def plain(v):
    if isinstance(v, (list, tuple)):
        return [plain(x) for x in v]
    return v


def before_span(s, t0):
    return {
        "name": s.name,
        "span_id": format(s.context.span_id, "016x"),
        "parent_id": format(s.parent.span_id, "016x") if s.parent else "",
        "start_ms": round((s.start_time - t0) / 1e6, 1),
        "duration_ms": round((s.end_time - s.start_time) / 1e6, 1),
        "status": s.status.status_code.name,
        "status_message": s.status.description or "",
        "attrs": {k: plain(v) for k, v in s.attributes.items()},
        "events": [{"name": e.name, "attrs": {k: plain(v) for k, v in e.attributes.items()}} for e in s.events],
        "resource": {k: plain(v) for k, v in s.resource.attributes.items()},
    }


def scrub_paths(obj):
    """Stack traces carry the capturing machine's folders; swap them for neutral labels.
    This is the ONLY change made to recorded data, applied identically to before and after."""
    if isinstance(obj, dict):
        return {k: scrub_paths(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [scrub_paths(v) for v in obj]
    if isinstance(obj, str):
        return obj.replace(str(ROOT), "<repo>").replace(sys.prefix, "<venv>")
    return obj


# the FAKE secrets the agent sends in --pii mode (agent.py PII_QUESTION, langgraph_agent.py run_agent / run_tool)
FAKE_SECRETS = ["john.doe@example.com", "98765 43210", "4111 1111 1111 1111", "123-45-6789", "00481516",
                "abcdefghijklmnop1234567890", "not-a-real-password"]

runs = []
for sid, label, command, kw in SCENARIOS:
    memory.clear()
    backend.reset()
    trace_id = lg.run_agent(tracer, kw["question"], "mock", kw["fail"], kw["pii"])
    provider.force_flush()
    raw = [s for s in memory.get_finished_spans() if format(s.context.trace_id, "032x") == trace_id]
    received = backend.wait_for(lambda s: s["trace_id"] == trace_id and s["name"] == "agent.run", timeout=60)
    time.sleep(1)
    with backend.lock:
        after = {s["span_id"]: s for s in backend.spans if s["trace_id"] == trace_id}
    assert len(after) == len(raw), f"{sid}: sent {len(raw)} spans, backend got {len(after)}"
    t0 = min(s.start_time for s in raw)
    spans = []
    for s in sorted(raw, key=lambda s: s.start_time):
        b = before_span(s, t0)
        a = after[b["span_id"]]
        b["after"] = {"attrs": a["attrs"], "events": a["events"], "status_message": a["status_message"],
                      "resource": a["resource"]}
        spans.append(b)
    spans = scrub_paths(spans)
    before_text = json.dumps([{k: v for k, v in sp.items() if k != "after"} for sp in spans], ensure_ascii=False)
    after_text = json.dumps([sp["after"] for sp in spans], ensure_ascii=False)
    leaks = [{"secret": x, "before": before_text.count(x), "after": after_text.count(x)} for x in FAKE_SECRETS]
    runs.append({"id": sid, "leak_check": leaks, "label": label, "command": command, "question": kw["question"],
                 "trace_id": trace_id, "spans": spans})
    print(f"{sid}: {len(spans)} spans, trace {trace_id}")

# ---- the gateway's door: an export with no key / a wrong key must be refused ----
from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import ExportTraceServiceRequest  # noqa: E402

body = ExportTraceServiceRequest().SerializeToString()
auth = []
for case, headers in [("no key", {}), ("wrong key", {"Authorization": "Bearer wrong-key-0000000000"}),
                      ("correct key", {"Authorization": f"Bearer {AGENT_KEY}"})]:
    r = requests.post(f"{collector.http_url}/v1/traces", data=body, verify=collector.ca,
                      headers={"Content-Type": "application/x-protobuf", **headers}, timeout=10)
    auth.append({"case": case, "status": r.status_code})
    print(f"auth {case}: HTTP {r.status_code}")

provider.shutdown()
collector.stop()

# ---- the exact rules, quoted from the project's config ----
cfg = yaml.safe_load((ROOT / "collector" / "config.yaml").read_text(encoding="utf-8"))
statements = {blk["context"]: blk["statements"] for blk in cfg["processors"]["transform/redact"]["trace_statements"]}

version = subprocess.run([os.environ["OTELCOL_BIN"], "--version"], capture_output=True, text=True).stdout.strip()
commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()

OUT.write_text(json.dumps({
    "source": {"repo": "AI-Observability-Platform", "commit": commit, "collector": version,
               "config": "collector/config.yaml", "llm": "scripted mock LLM (agent.py mock_reply)",
               "backend": "tests/conftest.py fake Langfuse receiver",
               "captured": time.strftime("%Y-%m-%d"),
               "note": "file paths inside stack traces replaced with <repo> / <venv>; nothing else edited"},
    "pipeline": cfg["service"]["pipelines"]["traces"],
    "rules": statements,
    "enrich": cfg["processors"]["resource/enrich"]["attributes"],
    "auth": auth,
    "runs": runs,
}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {OUT}")
