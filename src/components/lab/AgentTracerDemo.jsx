import { useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import snapshots from '../../data/agentTraceSnapshots.json';

const LABEL_RE = /\[REDACTED_[A-Z]+\]/g;
const show = (v) => (Array.isArray(v) ? v.join(', ') : String(v));
const ms = (n) => (n >= 1 ? Math.round(n) + ' ms' : n.toFixed(1) + ' ms');

/* The regex inside a collector statement, for display: the last quoted argument but one. */
function patternOf(statement) {
  const parts = [...statement.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\\\/g, '\\'));
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0] || statement;
}

/* Which statement of the given context produced each redaction label (read from the config). */
function ruleFor(context, label) {
  const list = snapshots.rules[context] || [];
  const hit = list.find((s) => s.includes(`"${label}"`));
  return hit ? patternOf(hit) : null;
}
const DELETE_RULE = patternOf(snapshots.rules.span.find((s) => s.startsWith('delete_matching_keys')));

/* Compare what the agent produced with what the backend stored, for one span. */
function diffSpan(s) {
  const rows = Object.entries(s.attrs).map(([key, before]) => {
    const stored = key in s.after.attrs;
    const after = s.after.attrs[key];
    if (!stored) return { key, before, kind: 'deleted' };
    if (show(after) === show(before)) return { key, before, after, kind: 'same' };
    const labels = [...new Set(show(after).match(LABEL_RE) || [])];
    return { key, before, after, kind: 'masked', labels };
  });
  const events = s.events.map((e, i) => {
    const after = s.after.events[i] || {};
    return Object.entries(e.attrs).map(([key, before]) => ({
      key,
      before,
      after: after[key],
      kind: !(key in after) ? 'deleted' : show(after[key]) === show(before) ? 'same' : 'masked',
      labels: [...new Set(show(after[key] ?? '').match(LABEL_RE) || [])]
    }));
  });
  const status =
    s.status_message && s.status_message !== s.after.status_message
      ? {
          before: s.status_message,
          after: s.after.status_message,
          labels: [...new Set(s.after.status_message.match(LABEL_RE) || [])]
        }
      : null;
  const changes =
    rows.filter((r) => r.kind !== 'same').length +
    events.flat().filter((r) => r.kind !== 'same').length +
    (status ? 1 : 0);
  return { rows, events, status, changes };
}

/* Mark the fake secrets in raw text, and the redaction labels in stored text. */
function Marked({ text, secrets, after }) {
  const str = show(text);
  const re = after
    ? LABEL_RE
    : secrets.length
      ? new RegExp(secrets.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
      : null;
  if (!re) return str;
  const out = [];
  let last = 0;
  for (const hit of str.matchAll(re)) {
    if (hit.index > last) out.push(str.slice(last, hit.index));
    out.push(
      <mark key={hit.index} className={after ? 'at-mark-label' : 'at-mark-secret'}>
        {hit[0]}
      </mark>
    );
    last = hit.index + hit[0].length;
  }
  out.push(str.slice(last));
  return out;
}

function Rule({ context, labels }) {
  return (
    <div className="at-rule mono">
      {labels.map((l) => (
        <span key={l}>
          {l} ← <code>{ruleFor(context, l) || 'rule not found in config'}</code>
        </span>
      ))}
    </div>
  );
}

function ValueRow({ row, secrets, context }) {
  const long = show(row.before).length > 160;
  return (
    <li className={'at-row is-' + row.kind}>
      <div className="at-row-head">
        <code className="at-key mono">{row.key}</code>
        <span className="at-kind mono">
          {row.kind === 'deleted' ? 'Dropped' : row.kind === 'masked' ? 'Masked' : 'Unchanged'}
        </span>
      </div>
      {row.kind === 'same' ? (
        <div className={'at-val mono' + (long ? ' is-long' : '')}>{show(row.before)}</div>
      ) : (
        <div className="at-pair">
          <div>
            <span className="at-side mono">Agent sent</span>
            <div className={'at-val mono' + (long ? ' is-long' : '')}>
              <Marked text={row.before} secrets={secrets} />
            </div>
          </div>
          <div>
            <span className="at-side mono">Langfuse stored</span>
            <div className={'at-val mono' + (long ? ' is-long' : '')}>
              {row.kind === 'deleted' ? (
                <em>attribute removed</em>
              ) : (
                <Marked text={row.after} secrets={secrets} after />
              )}
            </div>
          </div>
        </div>
      )}
      {row.kind === 'deleted' && (
        <div className="at-rule mono">
          <span>
            name matches <code>{DELETE_RULE}</code>
          </span>
        </div>
      )}
      {row.kind === 'masked' && <Rule context={context} labels={row.labels} />}
    </li>
  );
}

function Inspector({ span, secrets }) {
  const d = diffSpan(span);
  const changed = d.rows.filter((r) => r.kind !== 'same');
  const same = d.rows.filter((r) => r.kind === 'same');
  return (
    <div className="at-inspector">
      <div className="at-insp-head">
        <h2 className="mono">{span.name}</h2>
        <span className="mono">
          {ms(span.duration_ms)} · {span.status === 'ERROR' ? 'error' : 'ok'} ·{' '}
          {d.changes ? `${d.changes} change${d.changes > 1 ? 's' : ''} at the gateway` : 'stored unchanged'}
        </span>
      </div>

      {d.status && (
        <>
          <div className="lab-label mono">Error message (status.message)</div>
          <ul className="at-rows">
            <ValueRow
              row={{ key: 'status.message', kind: 'masked', ...d.status }}
              secrets={secrets}
              context="span"
            />
          </ul>
        </>
      )}

      {changed.length > 0 && (
        <>
          <div className="lab-label mono">Changed attributes</div>
          <ul className="at-rows">
            {changed.map((r) => (
              <ValueRow key={r.key} row={r} secrets={secrets} context="span" />
            ))}
          </ul>
        </>
      )}

      {d.events.map((rows, i) => (
        <div key={i}>
          <div className="lab-label mono">Exception event</div>
          <ul className="at-rows">
            {rows
              .filter((r) => r.key !== 'exception.stacktrace')
              .map((r) => (
                <ValueRow key={r.key} row={r} secrets={secrets} context="spanevent" />
              ))}
          </ul>
          {rows
            .filter((r) => r.key === 'exception.stacktrace')
            .map((r) => (
              <details key={r.key} className="at-details">
                <summary className="mono">
                  Stack trace ({r.kind === 'same' ? 'unchanged' : 'masked too'})
                </summary>
                <div className="at-pair">
                  <div>
                    <span className="at-side mono">Agent sent</span>
                    <pre className="at-val mono is-long">
                      <Marked text={r.before} secrets={secrets} />
                    </pre>
                  </div>
                  <div>
                    <span className="at-side mono">Langfuse stored</span>
                    <pre className="at-val mono is-long">
                      <Marked text={r.after} secrets={secrets} after />
                    </pre>
                  </div>
                </div>
              </details>
            ))}
        </div>
      ))}

      <details className="at-details">
        <summary className="mono">
          {same.length} attribute{same.length === 1 ? '' : 's'} stored unchanged
        </summary>
        <ul className="at-rows">
          {same.map((r) => (
            <ValueRow key={r.key} row={r} secrets={secrets} context="span" />
          ))}
        </ul>
      </details>
    </div>
  );
}

function Waterfall({ run, active, onPick }) {
  const total = Math.max(...run.spans.map((s) => s.start_ms + s.duration_ms));
  const depth = {};
  for (const s of run.spans) depth[s.span_id] = s.parent_id in depth ? depth[s.parent_id] + 1 : 0;
  return (
    <ol className="at-waterfall" aria-label="Spans in this trace">
      {run.spans.map((s) => {
        const d = diffSpan(s);
        const on = s.span_id === active;
        return (
          <li key={s.span_id}>
            <button
              type="button"
              className={'at-span' + (on ? ' is-active' : '') + (s.status === 'ERROR' ? ' is-error' : '')}
              aria-pressed={on}
              onClick={() => onPick(s.span_id)}
              style={{ '--depth': depth[s.span_id] }}
            >
              <span className="at-span-name mono">{s.name}</span>
              <span className="at-span-meta mono">
                {ms(s.duration_ms)}
                {d.changes > 0 && <span className="at-span-red">{d.changes} redacted</span>}
              </span>
              <span className="at-track" aria-hidden="true">
                <span
                  style={{
                    left: (s.start_ms / total) * 100 + '%',
                    width: Math.max((s.duration_ms / total) * 100, 0.6) + '%'
                  }}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* Open on the failing span if it was redacted, else the first span the gateway changed. */
const firstChanged = (run) => {
  const changed = run.spans.filter((s) => diffSpan(s).changes > 0);
  return (changed.find((s) => s.status === 'ERROR') || changed[0] || run.spans[0]).span_id;
};

export default function AgentTracerDemo({ experiment }) {
  const reduce = useReducedMotion();
  const { runs, source, pipeline, auth, enrich } = snapshots;
  const [runId, setRunId] = useState('pii');
  const run = runs.find((r) => r.id === runId);
  const [spanId, setSpanId] = useState(() => firstChanged(run));
  const span = run.spans.find((s) => s.span_id === spanId) || run.spans[0];

  const secrets = run.leak_check.filter((l) => l.before > 0).map((l) => l.secret);
  const sent = run.leak_check.reduce((n, l) => n + l.before, 0);
  const stored = run.leak_check.reduce((n, l) => n + l.after, 0);
  const diffs = run.spans.map(diffSpan);
  const dropped = diffs.reduce((n, d) => n + d.rows.filter((r) => r.kind === 'deleted').length, 0);
  const masked = diffs.reduce((n, d) => n + d.changes, 0) - dropped;
  const refused = auth.filter((a) => a.case !== 'correct key');

  const root = run.spans[0];
  const added = Object.keys(root.after.resource).filter((k) => !(k in root.resource));

  const pickRun = (id) => {
    setRunId(id);
    setSpanId(firstChanged(runs.find((r) => r.id === id)));
  };

  return (
    <m.section
      className="lab-playground"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <header className="lab-head">
        <div className="eyebrow">{experiment.number} / Experiment</div>
        <h1 className="lab-title disp">{experiment.title}</h1>
        <p className="lab-lead">{experiment.subtitle}</p>
        <p className="lab-note">
          A LangGraph agent traces every model and tool call with OpenTelemetry. Before anything reaches
          Langfuse it passes a collector gateway that checks the agent&rsquo;s key, deletes secret-looking
          attributes and masks sensitive values. Each span below is shown twice: as the agent sent it, and as
          the backend stored it.
        </p>
      </header>

      <div className="lab-recorded-banner" role="note">
        <div className="lab-recorded-badge mono">
          <span className="lab-health-dot is-ok" aria-hidden="true" />
          <span>Recorded Trace Capture (Static Snapshot · Not a Live Agent)</span>
        </div>
        <div className="lab-recorded-meta mono">
          <span>Gateway: {source.collector}, the project&rsquo;s own config</span>
          <span>LLM: scripted mock (the project&rsquo;s --mock mode)</span>
          <span>Backend: test receiver standing in for Langfuse</span>
          <span>All sensitive values are fake test data</span>
          <span>Commit {source.commit}</span>
        </div>
      </div>

      <ul className="sq-stats at-stats" aria-label="This run at the gateway">
        <li>
          <b className="disp">{run.spans.length}</b>
          <span className="mono">Spans in the trace</span>
        </li>
        <li>
          <b className="disp">{sent}</b>
          <span className="mono">Copies of fake secrets sent</span>
        </li>
        <li>
          <b className={'disp' + (stored === 0 ? ' is-ok' : ' is-bad')}>{stored}</b>
          <span className="mono">Copies stored by Langfuse</span>
        </li>
        <li>
          <b className="disp">{dropped}</b>
          <span className="mono">Attributes dropped</span>
        </li>
        <li>
          <b className="disp">{masked}</b>
          <span className="mono">Values masked</span>
        </li>
        <li>
          <b className="disp">{refused.every((a) => a.status === 401) ? '401' : '—'}</b>
          <span className="mono">Export without the key</span>
        </li>
      </ul>

      <section className="lab-controls" aria-label="Recorded runs">
        <div className="lab-samples">
          <span className="lab-label mono">Agent runs (the agent&rsquo;s own command-line modes)</span>
          <div className="lab-sample-row">
            {runs.map((r) => {
              const on = r.id === runId;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={'lab-sample-btn' + (on ? ' is-active' : '')}
                  aria-pressed={on}
                  onClick={() => pickRun(r.id)}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          <code className="at-command mono">$ {run.command}</code>
        </div>
      </section>

      <ol className="at-pipeline mono" aria-label="Collector pipeline, in order">
        <li>Agent</li>
        <li>
          {pipeline.receivers[0]} receiver <small>TLS + bearer key</small>
        </li>
        {pipeline.processors.map((p) => (
          <li key={p} className={p === 'transform/redact' ? 'is-key' : ''}>
            {p}
          </li>
        ))}
        <li>Langfuse</li>
      </ol>

      <div className="at-grid">
        <div className="at-col at-col-trace">
          <div className="lab-label mono">Trace · {run.trace_id.slice(0, 16)}…</div>
          <div className="at-question">
            <span className="at-side mono">Question</span>
            <p>
              <Marked text={run.question} secrets={secrets} />
            </p>
          </div>
          <Waterfall run={run} active={span.span_id} onPick={setSpanId} />
          <p className="lab-strategy-hint mono">
            The 300 ms model calls are the mock LLM&rsquo;s built-in pause. Pick a span to inspect it.
          </p>
        </div>

        <div className="at-col at-col-insp">
          <div className="lab-label mono">Span inspector</div>
          <Inspector key={run.id + span.span_id} span={span} secrets={secrets} />
        </div>

        <div className="at-col at-col-extras">
          <div className="lab-label mono">Leak check · whole trace</div>
          <div className="at-leak-scroll" tabIndex={0} role="region" aria-label="Leak check table">
            <table className="at-leak">
              <thead className="mono">
                <tr>
                  <th scope="col">Fake value</th>
                  <th scope="col">Times sent</th>
                  <th scope="col">Times stored</th>
                </tr>
              </thead>
              <tbody>
                {run.leak_check.map((l) => (
                  <tr key={l.secret}>
                    <th scope="row" className="mono">
                      {l.secret}
                    </th>
                    <td className="mono">{l.before}</td>
                    <td className={'mono' + (l.after ? ' is-bad' : ' is-ok')}>{l.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sent === 0 && (
            <p className="lab-strategy-hint mono">
              This run carries no sensitive data, so nothing is redacted.
            </p>
          )}

          <div className="lab-label mono">Added by the gateway (resource/enrich)</div>
          <ul className="at-enrich mono">
            {added.map((k) => (
              <li key={k}>
                <code>{k}</code> = {root.after.resource[k]}
              </li>
            ))}
          </ul>
          <p className="lab-strategy-hint mono">
            Configured as {enrich.map((e) => e.key).join(' and ')}; the test harness sets the environment to
            &ldquo;test&rdquo;.
          </p>

          <div className="lab-label mono">The door · same export, three keys</div>
          <ul className="at-auth mono">
            {auth.map((a) => (
              <li key={a.case} className={a.status === 200 ? 'is-ok' : 'is-bad'}>
                <span>{a.case}</span>
                <b>HTTP {a.status}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <aside className="lab-local-box" aria-label="Run AI-Observability-Platform locally">
        <div className="lab-local-head">
          <div>
            <div className="eyebrow">Reproduce Locally</div>
            <h2 className="lab-local-title disp">Send a Trace Through the Gateway</h2>
          </div>
          <a href={experiment.repoUrl} target="_blank" rel="noopener noreferrer" className="lab-btn-primary">
            <span>GitHub Repository</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="lab-local-desc">
          These spans come from the project&rsquo;s real agent and its real collector config, run through its
          own test harness. Spans were recorded as they left the agent and as the backend received them; the
          only edit is replacing local folder names in stack traces. The capture script is in this
          site&rsquo;s repo at <code className="mono">scripts/lab/capture_agent_tracer.py</code>.
        </p>
        <pre
          className="lab-local-cmd mono"
          tabIndex={0}
          role="region"
          aria-label="Commands to run the redaction tests"
        >
          {`git clone https://github.com/praneeth-hari/AI-Observability-Platform.git
cd AI-Observability-Platform && python3.11 -m venv .venv && . .venv/bin/activate
pip install -r tests/requirements.txt
# Docker running, or OTELCOL_BIN=/path/to/otelcol-contrib (v0.165.0)
pytest tests/test_redaction.py tests/test_langgraph_agent.py`}
        </pre>
      </aside>
    </m.section>
  );
}
