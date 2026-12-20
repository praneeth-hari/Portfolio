import { useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { STATEMENT_FIELDS, STATEMENT_FINANCIAL, STATEMENT_LAYOUTS } from '../../data/lab.js';
import snapshots from '../../data/statementSnapshots.json';

const BASE = import.meta.env.BASE_URL;
const fieldName = (f) => STATEMENT_FIELDS[f] || f;
const where = (row) => (row == null ? 'header' : `row ${row + 1}`);
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 + '%' : '—');

/* Every cell of a document, with where it sits, for the "missed" list and the page boxes. */
function allCells(doc) {
  const cells = Object.entries(doc.header).map(([field, c]) => ({ ...c, row: null, field }));
  for (const r of doc.rows)
    for (const [field, c] of Object.entries(r.fields)) cells.push({ ...c, row: r.row, field });
  return cells;
}

function Box({ bbox, page, tone, active, label }) {
  const pad = 1.5;
  const x0 = Math.max(0, bbox.x0 - pad);
  const y0 = Math.max(0, bbox.y0 - pad);
  const x1 = Math.min(page.width, bbox.x1 + pad);
  const y1 = Math.min(page.height, bbox.y1 + pad);
  return (
    <span
      className={'sq-box is-' + tone + (active ? ' is-active' : '')}
      style={{
        left: (x0 / page.width) * 100 + '%',
        top: (y0 / page.height) * 100 + '%',
        width: ((x1 - x0) / page.width) * 100 + '%',
        height: ((y1 - y0) / page.height) * 100 + '%'
      }}
      title={label}
      aria-hidden="true"
    />
  );
}

function Verdict({ item }) {
  if (item.ok === true) return <span className="sq-verdict is-ok mono">Answer key: read correctly</span>;
  if (item.ok === false)
    return (
      <span className="sq-verdict is-bad mono">
        Answer key: wrong, should be <b>{String(item.truth)}</b>
      </span>
    );
  return null;
}

export default function StatementIqDemo({ experiment }) {
  const reduce = useReducedMotion();
  const { docs, groups } = snapshots;
  // open on the statement whose balance chain breaks: it shows a flag, a suggestion and the answer key
  const [docId, setDocId] = useState((docs.find((d) => d.id === 'drcr_single_amount_00') || docs[0]).id);
  const [pageNo, setPageNo] = useState(0);
  const [active, setActive] = useState(null);
  const doc = docs.find((d) => d.id === docId) || docs[0];
  const page = doc.pages[pageNo] || doc.pages[0];

  const cells = allCells(doc);
  const missed = cells.filter((c) => c.ok === false && !c.needs_review);
  const wrongFinancial = cells.filter((c) => c.ok === false && STATEMENT_FINANCIAL.includes(c.field));
  const missedFinancial = wrongFinancial.filter((c) => !c.needs_review);
  const keyOf = (c) => (c.row == null ? 'h:' : 'r' + c.row + ':') + c.field;

  const boxes = [
    ...doc.review.map((q) => ({ key: q.key, bbox: q.bbox, tone: 'review', label: 'Sent to review' })),
    ...missed.map((c) => ({ key: keyOf(c), bbox: c.bbox, tone: 'missed', label: 'Wrong, not flagged' }))
  ].filter((b) => b.bbox && b.bbox.page === pageNo);

  const select = (key, bbox) => {
    setActive(key);
    if (bbox && bbox.page !== pageNo) setPageNo(bbox.page);
  };
  const pickDoc = (id) => {
    setDocId(id);
    setPageNo(0);
    setActive(null);
  };

  const grouped = groups
    .map((g) => ({ ...g, items: doc.review.filter((q) => q.group === g.id) }))
    .filter((g) => g.items.length);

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
          Every field gets a confidence score from OCR plus arithmetic: the running balance must add up row by
          row. Fields under the threshold (0.90, or 0.80 for descriptions) go to a human. Suggestions are
          offered, never applied automatically.
        </p>
      </header>

      <div className="lab-recorded-banner" role="note">
        <div className="lab-recorded-badge mono">
          <span className="lab-health-dot is-ok" aria-hidden="true" />
          <span>Recorded Pipeline Run (Static Snapshot · Not a Live Upload)</span>
        </div>
        <div className="lab-recorded-meta mono">
          <span>Statements: synthetic, phone-photo quality scans</span>
          <span>Pipeline: RapidOCR → table extraction → reconciliation → scoring</span>
          <span>Right/wrong: the project&rsquo;s own evaluator vs ground truth</span>
          <span>
            Commit {snapshots.source_commit.slice(0, 7)} · {snapshots.environment}
          </span>
        </div>
      </div>

      <section className="lab-controls" aria-label="Sample statements">
        <div className="lab-samples">
          <span className="lab-label mono">Synthetic statement scans</span>
          <div className="lab-sample-row">
            {docs.map((d) => {
              const on = d.id === doc.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  className={'lab-sample-btn' + (on ? ' is-active' : '')}
                  aria-pressed={on}
                  title={STATEMENT_LAYOUTS[d.layout] || d.layout}
                  onClick={() => pickDoc(d.id)}
                >
                  {d.bank}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <ul className="sq-stats" aria-label="Results for this statement">
        <li>
          <b className="disp">
            {doc.matched_rows}/{doc.truth_rows}
          </b>
          <span className="mono">Rows found</span>
        </li>
        <li>
          <b className="disp">{doc.fields_total}</b>
          <span className="mono">Fields read</span>
        </li>
        <li>
          <b className="disp">{doc.fields_review}</b>
          <span className="mono">Sent to review ({pct(doc.fields_review, doc.fields_total)})</span>
        </li>
        <li>
          <b className="disp">
            {doc.wrong_caught}/{doc.fields_wrong}
          </b>
          <span className="mono">Wrong fields flagged</span>
        </li>
        <li>
          <b className={'disp ' + (missedFinancial.length ? 'is-bad' : 'is-ok')}>{missedFinancial.length}</b>
          <span className="mono">Wrong dates &amp; amounts not flagged</span>
        </li>
        <li>
          <b className={'disp ' + (doc.reconciles ? 'is-ok' : 'is-bad')}>{doc.reconciles ? 'Yes' : 'No'}</b>
          <span className="mono">Balance chain closes</span>
        </li>
      </ul>

      <div className="sq-grid">
        <div className="sq-viewer">
          <div className="sq-viewer-head">
            <span className="lab-label mono">
              {STATEMENT_LAYOUTS[doc.layout] || doc.layout} · page {pageNo + 1} of {doc.pages.length}
            </span>
            {doc.pages.length > 1 && (
              <div className="sq-pages" role="group" aria-label="Pages">
                {doc.pages.map((p, i) => (
                  <button
                    key={p.image}
                    type="button"
                    className={'lab-tab' + (i === pageNo ? ' is-active' : '')}
                    aria-pressed={i === pageNo}
                    onClick={() => setPageNo(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="sq-page">
            <img
              src={BASE + page.image}
              alt={`Scanned page ${pageNo + 1} of a synthetic ${doc.bank} statement`}
              width={page.px_width}
              height={page.px_height}
              decoding="async"
            />
            {boxes.map((b) => (
              <Box
                key={b.key}
                bbox={b.bbox}
                page={page}
                tone={b.tone}
                active={b.key === active}
                label={b.label}
              />
            ))}
          </div>
          <ul className="sq-legend mono" aria-label="Legend">
            <li>
              <span className="sq-swatch is-review" aria-hidden="true" /> Sent to review
            </li>
            <li>
              <span className="sq-swatch is-missed" aria-hidden="true" /> Wrong, not flagged
            </li>
            <li>
              <span className="sq-swatch is-active" aria-hidden="true" /> Selected
            </li>
          </ul>
          <p className="lab-strategy-hint mono">
            Full pipeline on this scan: {(doc.pipeline_ms / 1000).toFixed(1)} s on CPU
          </p>
        </div>

        <div className="sq-side">
          <div className="lab-label mono">Review queue · {doc.review.length} field(s) for a human</div>
          {grouped.map((g) => (
            <section key={g.id} className="sq-group" aria-label={g.label}>
              <div className="sq-group-head">
                <strong>{g.label}</strong>
                <span>{g.hint}</span>
              </div>
              <ul className="sq-items">
                {g.items.map((q) => (
                  <li key={q.key}>
                    <button
                      type="button"
                      className={'sq-item' + (q.key === active ? ' is-active' : '')}
                      aria-pressed={q.key === active}
                      onClick={() => select(q.key, q.bbox)}
                    >
                      <span className="sq-item-head">
                        <span className="sq-item-title">
                          {fieldName(q.field)} <span className="mono">{where(q.row)}</span>
                        </span>
                        <span className="sq-conf mono">conf {q.confidence.toFixed(2)}</span>
                      </span>
                      <span className="sq-read mono">read: {q.text}</span>
                      {q.reasons?.map((r) => (
                        <span key={r} className="sq-reason">
                          {r}
                        </span>
                      ))}
                      {q.suggestion != null && (
                        <span className="sq-sugg mono">
                          suggests: {String(q.suggestion)}
                          {q.suggestion_verified ? ' (confirmed by the next row)' : ''}
                          {q.truth != null && String(q.suggestion) === String(q.truth)
                            ? ' · matches answer key'
                            : ''}
                        </span>
                      )}
                      <Verdict item={q} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <div className="lab-label mono sq-missed-label">
            Errors the review queue missed · {missed.length}
          </div>
          {missed.length === 0 ? (
            <p className="sq-none">None: every field the pipeline read wrong was sent to review.</p>
          ) : (
            <ul className="sq-items">
              {missed.map((c) => {
                const key = keyOf(c);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={'sq-item is-missed' + (key === active ? ' is-active' : '')}
                      aria-pressed={key === active}
                      onClick={() => select(key, c.bbox)}
                    >
                      <span className="sq-item-head">
                        <span className="sq-item-title">
                          {fieldName(c.field)} <span className="mono">{where(c.row)}</span>
                        </span>
                        <span className="sq-conf mono">conf {c.confidence.toFixed(2)}</span>
                      </span>
                      <span className="sq-read mono">read: {c.text}</span>
                      <Verdict item={c} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {missed.length > 0 && missedFinancial.length === 0 && (
            <p className="sq-none">
              All misses are free text. No date or amount was wrong without being flagged: descriptions use a
              lower threshold (0.80) to keep review load down, a trade-off the project documents.
            </p>
          )}
        </div>
      </div>

      <aside className="lab-local-box" aria-label="Run Bank Statement Intelligence locally">
        <div className="lab-local-head">
          <div>
            <div className="eyebrow">Reproduce Locally</div>
            <h2 className="lab-local-title disp">Run the Pipeline on Your Machine</h2>
          </div>
          <a href={experiment.repoUrl} target="_blank" rel="noopener noreferrer" className="lab-btn-primary">
            <span>GitHub Repository</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="lab-local-desc">
          These results come from the project&rsquo;s own <code className="mono">extract_pdf()</code>,{' '}
          <code className="mono">review_queue()</code> and evaluator, run on the scans in its{' '}
          <code className="mono">samples/</code> folder. The capture script is in this site&rsquo;s repo at{' '}
          <code className="mono">scripts/lab/capture_statement_iq.py</code>.
        </p>
        <pre
          className="lab-local-cmd mono"
          tabIndex={0}
          role="region"
          aria-label="Commands to run the pipeline locally"
        >
          {`git clone https://github.com/praneeth-hari/Bank-Statement-Intelligence.git
cd Bank-Statement-Intelligence && python3.11 -m venv .venv && . .venv/bin/activate
pip install -e ".[ocr,api]"
python -m stmtai.api   # http://127.0.0.1:8000, upload a sample from samples/`}
        </pre>
      </aside>
    </m.section>
  );
}
