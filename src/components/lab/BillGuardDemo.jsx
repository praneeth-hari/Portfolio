import { useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { BILLGUARD_CHECKS, BILLGUARD_SCENARIOS, BILLGUARD_SEVERITY } from '../../data/lab.js';
import snapshots from '../../data/billguardSnapshots.json';

const BASE = import.meta.env.BASE_URL;
const rupees = (v) =>
  '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const checkName = (c) => BILLGUARD_CHECKS[c] || c;
const pct = (v) => (v == null ? '—' : Math.round(v * 100) + '%');

/* What happened to the error planted in this bill: caught, sent to review, or missed. */
function plantedOutcome(bill) {
  const real = bill.flags.filter((f) => f.severity !== 'info');
  if (bill.planted_errors.length === 0) {
    const overcharges = real.filter((f) => f.severity === 'overcharge');
    return overcharges.length === 0
      ? { tone: 'ok', title: 'No planted error', text: 'BillGuard raised no overcharge on this clean bill.' }
      : {
          tone: 'bad',
          title: 'False alarm',
          text: `BillGuard raised ${overcharges.length} overcharge flag(s) on a clean bill.`
        };
  }
  const p = bill.planted_errors[0];
  const hit = bill.flags.find((f) => f.check === p.check && f.line_no === p.line_no);
  const planted = `${checkName(p.check)} on line ${p.line_no}`;
  if (!hit) return { tone: 'bad', title: 'Missed', text: `Planted: ${planted}. BillGuard did not flag it.` };
  if (hit.severity === 'overcharge')
    return {
      tone: 'ok',
      title: 'Caught as overcharge',
      text: `Planted: ${planted} (${rupees(p.expected_overcharge)}). Flagged as an overcharge of ${rupees(hit.amount)}.`
    };
  return {
    tone: 'mid',
    title: hit.severity === 'couldnt_verify' ? "Flagged as couldn't verify" : 'Flagged for review',
    text: `Planted: ${planted}. BillGuard flagged the line without claiming money. Its reason: “${hit.message.replace(/^Line \d+: /, '')}”`
  };
}

function Evidence({ evidence }) {
  const values = evidence.values_compared || {};
  return (
    <details className="bg-evidence">
      <summary className="mono">Evidence</summary>
      {evidence.bill_line_text && (
        <p className="bg-ev-line mono">
          <span>Bill line read</span> {evidence.bill_line_text}
        </p>
      )}
      {evidence.formula && (
        <p className="bg-ev-line mono">
          <span>Rule</span> {evidence.formula}
        </p>
      )}
      {Object.keys(values).length > 0 && (
        <dl className="bg-ev-values mono">
          {Object.entries(values).map(([k, v]) => (
            <div key={k}>
              <dt>{k.replace(/_/g, ' ')}</dt>
              <dd>{String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {(evidence.source || evidence.order_no) && (
        <p className="bg-ev-line mono">
          <span>Source</span>{' '}
          {[evidence.source, evidence.order_no, evidence.source_version].filter(Boolean).join(' · ')}
        </p>
      )}
    </details>
  );
}

export default function BillGuardDemo({ experiment }) {
  const reduce = useReducedMotion();
  const { bills } = snapshots;
  // open on the arithmetic bill: it shows a caught overcharge with its formula
  const [billId, setBillId] = useState((bills.find((b) => b.scenario === 'arithmetic_line') || bills[0]).id);
  const bill = bills.find((b) => b.id === billId) || bills[0];
  const outcome = plantedOutcome(bill);
  const flagged = new Set(bill.flags.filter((f) => f.severity !== 'info').map((f) => f.line_no));
  const counts = bill.flags.reduce((acc, f) => ({ ...acc, [f.severity]: (acc[f.severity] || 0) + 1 }), {});
  const order = ['overcharge', 'review', 'couldnt_verify', 'info'];
  const flags = [...bill.flags].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));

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
          Rules decide, never the model: every money amount comes from a deterministic, tested check. When OCR
          or matching is unsure, BillGuard says &ldquo;couldn&rsquo;t verify&rdquo; instead of accusing.
        </p>
      </header>

      <div className="lab-recorded-banner" role="note">
        <div className="lab-recorded-badge mono">
          <span className="lab-health-dot is-ok" aria-hidden="true" />
          <span>Recorded Pipeline Run (Static Snapshot · Not a Live Upload)</span>
        </div>
        <div className="lab-recorded-meta mono">
          <span>Bills: synthetic, from BillGuard&rsquo;s eval set</span>
          <span>Pipeline: OCR → extraction → matching → rules</span>
          <span>Reference data: NPPA + Indian Medicine Dataset subset</span>
          <span>
            Commit {snapshots.source_commit.slice(0, 7)} · {snapshots.environment}
          </span>
        </div>
      </div>

      <section className="lab-controls" aria-label="Sample bills">
        <div className="lab-samples">
          <span className="lab-label mono">Synthetic sample bills</span>
          <div className="lab-sample-row">
            {bills.map((b) => {
              const active = b.id === bill.id;
              const sc = BILLGUARD_SCENARIOS[b.scenario] || { label: b.scenario };
              return (
                <button
                  key={b.id}
                  type="button"
                  className={'lab-sample-btn' + (active ? ' is-active' : '')}
                  aria-pressed={active}
                  title={sc.note}
                  onClick={() => setBillId(b.id)}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="bg-grid">
        <div className="bg-input">
          <div className="lab-label mono">Input · bill image</div>
          <a
            className="bg-bill"
            href={BASE + bill.image}
            target="_blank"
            rel="noopener noreferrer"
            title="Open the bill image at full size"
          >
            <img
              src={BASE + bill.image}
              alt={`Synthetic pharmacy bill ${bill.bill_no} from ${bill.shop_name}, total ${rupees(bill.bill_total)}`}
              width="1020"
              height="518"
              loading="lazy"
              decoding="async"
            />
          </a>
          <div className={'bg-outcome is-' + outcome.tone} role="status">
            <strong>{outcome.title}</strong>
            <p>{outcome.text}</p>
          </div>
        </div>

        <div className="bg-lines">
          <div className="lab-label mono">Lines the pipeline read</div>
          <div className="bg-table-wrap" tabIndex={0} role="region" aria-label="Lines the pipeline read">
            <table className="bg-table">
              <thead className="mono">
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Medicine (as read)</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Price</th>
                  <th scope="col">Amount</th>
                  <th scope="col">OCR</th>
                </tr>
              </thead>
              <tbody>
                {bill.items.map((it) => (
                  <tr key={it.line_no} className={flagged.has(it.line_no) ? 'is-flagged' : undefined}>
                    <td className="mono">{it.line_no}</td>
                    <td>{it.name}</td>
                    <td className="mono">{it.qty}</td>
                    <td className="mono">{it.unit_price}</td>
                    <td className="mono">{it.amount}</td>
                    <td className="mono">{pct(it.ocr_confidence)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lab-strategy-hint mono">
            Full pipeline on this bill: {(bill.pipeline_ms / 1000).toFixed(1)} s on CPU ·{' '}
            {bill.unparsed_lines} unparsed row(s)
          </p>
        </div>

        <div className="bg-output">
          <div className="lab-label mono">Output · audit report</div>
          <div className="bg-verdict">
            <div>
              <div className="bg-verdict-num disp">{rupees(bill.total_possible_overcharge)}</div>
              <div className="bg-verdict-label">total possible overcharge</div>
            </div>
            <ul className="bg-counts mono" aria-label="Flags by severity">
              {order.map((s) => (
                <li key={s} className={'is-' + s}>
                  <b>{counts[s] || 0}</b> {BILLGUARD_SEVERITY[s]}
                </li>
              ))}
            </ul>
          </div>

          <ul className="bg-flags" aria-label="Findings">
            {flags.map((f, i) => (
              <li key={i} className="bg-flag">
                <div className="bg-flag-head">
                  <span className="bg-flag-title">
                    {checkName(f.check)}
                    {f.line_no != null && <span className="bg-flag-line mono">line {f.line_no}</span>}
                  </span>
                  <span className={'bg-sev mono is-' + f.severity}>{BILLGUARD_SEVERITY[f.severity]}</span>
                </div>
                <p className="bg-flag-msg">{f.message}</p>
                <Evidence evidence={f.evidence} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <aside className="lab-local-box" aria-label="Run BillGuard locally">
        <div className="lab-local-head">
          <div>
            <div className="eyebrow">Reproduce Locally</div>
            <h2 className="lab-local-title disp">Run BillGuard on Your Machine</h2>
          </div>
          <a href={experiment.repoUrl} target="_blank" rel="noopener noreferrer" className="lab-btn-primary">
            <span>GitHub Repository</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="lab-local-desc">
          These results were captured by calling BillGuard&rsquo;s own{' '}
          <code className="mono">check_bill_image()</code> on the sample bills in its{' '}
          <code className="mono">eval/</code> folder, with the reference subset its CI uses. The capture
          script is in this site&rsquo;s repo at{' '}
          <code className="mono">scripts/lab/capture_billguard.py</code>.
        </p>
        <pre
          className="lab-local-cmd mono"
          tabIndex={0}
          role="region"
          aria-label="Commands to run BillGuard locally"
        >
          {`git clone https://github.com/praneeth-hari/BillGuard.git
cd BillGuard && python3.11 -m venv .venv && . .venv/bin/activate
pip install -e backend
python -m eval.run_eval --set ci --reference-fixture backend/tests/fixtures/reference_subset`}
        </pre>
      </aside>
    </m.section>
  );
}
