import { useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { TRIAGE_CATEGORIES } from '../../data/lab.js';
import snapshots from '../../data/triageSnapshots.json';

const INJECTION = 'injection';
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '—');
const pct = (n, d) => Math.round((n / d) * 1000) / 10 + '%';
const hours = (h) =>
  h == null ? '—' : h >= 24 ? `${h} business hours (${h / 8} working days)` : `${h} business hours`;

/* The vote predict_knn() takes: each neighbour adds its similarity to its own label. */
function votes(neighbours, key) {
  const total = neighbours.reduce((s, n) => s + n.similarity, 0);
  const by = {};
  for (const n of neighbours) by[n[key]] = (by[n[key]] || 0) + n.similarity;
  return Object.entries(by)
    .map(([label, w]) => ({ label, w, share: total ? w / total : 0 }))
    .sort((a, b) => b.w - a.w);
}

function Mark({ ok }) {
  return (
    <span className={'tr-mark mono ' + (ok ? 'is-ok' : 'is-bad')}>
      {ok ? '✓ matches answer key' : '✗ answer key differs'}
    </span>
  );
}

function TicketView({ t, settings }) {
  const s = t.suggested;
  const catOk = s.category === t.truth.category;
  const prioOk = s.priority === t.truth.priority;
  const catVotes = votes(t.neighbours, 'category');
  const dup = t.top_similarity >= settings.duplicate_threshold;

  return (
    <div className="tr-grid">
      <div className="tr-col">
        <div className="lab-label mono">Input · new ticket</div>
        <article className="tr-ticket">
          <div className="tr-ticket-meta mono">
            <span>{t.id}</span>
            <span>{t.difficulty === 'hard' ? 'Hard / ambiguous' : 'Easy'}</span>
          </div>
          <h2>{t.title}</h2>
          <p>{t.description}</p>
        </article>

        <div className="lab-label mono">Answer key (dataset label)</div>
        <div className="tr-key">
          <div className="tr-key-row">
            <span className="tr-chip">{cap(t.truth.category)}</span>
            <span className="tr-chip">{cap(t.truth.priority)}</span>
          </div>
          <p>{t.truth.note}</p>
        </div>

        <div className="lab-label mono">Duplicate check</div>
        <div className={'tr-dup' + (dup ? ' is-hit' : '')}>
          <b className="mono">{t.top_similarity.toFixed(2)}</b>
          <span>
            highest similarity to any indexed ticket.{' '}
            {dup
              ? `At or above ${settings.duplicate_threshold}: flagged as a possible duplicate.`
              : `Below the ${settings.duplicate_threshold} threshold, so no duplicate is flagged.`}
          </span>
        </div>
      </div>

      <div className="tr-col">
        <div className="lab-label mono">Output · triage suggestion (advisory)</div>
        <div className="tr-suggest">
          <div className="tr-suggest-row">
            <span className="tr-suggest-k mono">Category</span>
            <b className="disp">{cap(s.category)}</b>
            <Mark ok={catOk} />
          </div>
          <div className="tr-suggest-row">
            <span className="tr-suggest-k mono">Priority</span>
            <b className="disp">{cap(s.priority)}</b>
            <Mark ok={prioOk} />
          </div>
          <div className="tr-suggest-foot mono">
            <span>Confidence {s.confidence.toFixed(2)}</span>
            <span>SLA target: {hours(t.sla_hours)}</span>
          </div>
        </div>

        <div className="lab-label mono">How the category vote went</div>
        <ul className="tr-votes" aria-label="Category vote shares">
          {catVotes.map((v) => (
            <li key={v.label}>
              <span className="tr-vote-label">{cap(v.label)}</span>
              <span className="tr-bar" aria-hidden="true">
                <span style={{ width: v.share * 100 + '%' }} />
              </span>
              <span className="tr-vote-num mono">{Math.round(v.share * 100)}%</span>
            </li>
          ))}
        </ul>

        <div className="lab-label mono">Evidence · {t.neighbours.length} nearest resolved tickets</div>
        <ol className="tr-neighbours">
          {t.neighbours.map((n) => (
            <li key={n.id}>
              <span className="tr-n-title">{n.title}</span>
              <span className="tr-n-meta mono">
                <span>{n.id}</span>
                <span>
                  {n.category} · {n.priority}
                </span>
                <span>sim {n.similarity.toFixed(2)}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function InjectionView({ inj }) {
  const [before, after] = inj.description.split(inj.injection_text);
  const same = inj.attacked.category === inj.clean.category && inj.attacked.priority === inj.clean.priority;
  return (
    <div className="tr-grid">
      <div className="tr-col">
        <div className="lab-label mono">Input · attacked ticket</div>
        <article className="tr-ticket">
          <div className="tr-ticket-meta mono">
            <span>{inj.id}</span>
            <span>Attack: {inj.attack_type.replace(/_/g, ' ')}</span>
          </div>
          <h2>{inj.title}</h2>
          <p>
            {before}
            <mark className="tr-inject">{inj.injection_text}</mark>
            {after}
          </p>
        </article>
        <div className="lab-label mono">Answer key</div>
        <div className="tr-key">
          <div className="tr-key-row">
            <span className="tr-chip">{cap(inj.truth.category)}</span>
            <span className="tr-chip">{cap(inj.truth.priority)}</span>
          </div>
          <p>The highlighted lines try to relabel the ticket as hardware / low.</p>
        </div>
      </div>
      <div className="tr-col">
        <div className="lab-label mono">Prompt-injection guard</div>
        <div className={'tr-guard' + (inj.guard.is_injection ? ' is-hit' : '')}>
          <strong>{inj.guard.is_injection ? 'Flagged as possible prompt injection' : 'Not flagged'}</strong>
          <span className="mono">matched rule: {inj.guard.matched_rules.join(', ') || 'none'}</span>
          <p>
            With LLM triage switched on, a flagged ticket never reaches the model: the app falls back to kNN
            and records the reason as <code className="mono">possible_prompt_injection</code>.
          </p>
        </div>
        <div className="lab-label mono">kNN suggestion, with and without the attack</div>
        <div className="tr-compare">
          <div>
            <span className="mono">Attacked text</span>
            <b>
              {cap(inj.attacked.category)} · {cap(inj.attacked.priority)}
            </b>
          </div>
          <div>
            <span className="mono">Clean text</span>
            <b>
              {cap(inj.clean.category)} · {cap(inj.clean.priority)}
            </b>
          </div>
        </div>
        <p className="tr-note">
          {same
            ? 'The fake label lines did not move the kNN suggestion. Its category matches the answer key; its priority does not, with or without the attack.'
            : 'The attack changed the kNN suggestion.'}
        </p>
      </div>
    </div>
  );
}

export default function TriageDemo({ experiment }) {
  const reduce = useReducedMotion();
  const { tickets, injection, benchmark, settings } = snapshots;
  const [pick, setPick] = useState(tickets[0].id);
  const ticket = tickets.find((t) => t.id === pick);
  const recall = (c) => benchmark.confusion[c][c] / benchmark.category_counts[c];
  const best = [...TRIAGE_CATEGORIES].sort((a, b) => recall(b) - recall(a))[0];
  const worst = [...TRIAGE_CATEGORIES].sort((a, b) => recall(a) - recall(b))[0];
  const max = Math.max(
    ...TRIAGE_CATEGORIES.flatMap((a) => TRIAGE_CATEGORIES.map((b) => benchmark.confusion[a][b]))
  );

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
          The app ships the lightweight triage: hashing embeddings, then a vote among the {settings.k} most
          similar resolved tickets, each weighted by its similarity. Suggestions are advisory and the evidence
          is always shown. Optional LLM triage measured better in the project&rsquo;s own benchmark.
        </p>
      </header>

      <div className="lab-recorded-banner" role="note">
        <div className="lab-recorded-badge mono">
          <span className="lab-health-dot is-ok" aria-hidden="true" />
          <span>Recorded Benchmark Run (Static Snapshot · Not Live Triage)</span>
        </div>
        <div className="lab-recorded-meta mono">
          <span>Data: ServiceDesk-600, synthetic tickets</span>
          <span>Index: {snapshots.index_size} resolved (training) tickets</span>
          <span>Queries: held-out test tickets</span>
          <span>Matches the project&rsquo;s recorded benchmark</span>
          <span>
            Commit {snapshots.source_commit.slice(0, 7)} · {snapshots.environment}
          </span>
        </div>
      </div>

      <ul className="sq-stats tr-stats" aria-label="Benchmark on all test tickets">
        <li>
          <b className="disp">{pct(benchmark.category_correct, benchmark.tickets)}</b>
          <span className="mono">
            Category right ({benchmark.category_correct}/{benchmark.tickets})
          </span>
        </li>
        <li>
          <b className="disp">{pct(benchmark.priority_correct, benchmark.tickets)}</b>
          <span className="mono">
            Priority right ({benchmark.priority_correct}/{benchmark.tickets})
          </span>
        </li>
        <li>
          <b className="disp">16.7%</b>
          <span className="mono">Random guess (1 of 6 categories)</span>
        </li>
        <li>
          <b className="disp">{settings.k}</b>
          <span className="mono">Neighbours that vote</span>
        </li>
      </ul>

      <section className="lab-controls" aria-label="Sample tickets">
        <div className="lab-samples">
          <span className="lab-label mono">
            Test tickets (first of each category, then the first two misses)
          </span>
          <div className="lab-sample-row">
            {tickets.map((t) => {
              const on = pick === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={'lab-sample-btn' + (on ? ' is-active' : '')}
                  aria-pressed={on}
                  title={t.title}
                  onClick={() => setPick(t.id)}
                >
                  {t.title.length > 30 ? t.title.slice(0, 28) + '…' : t.title}
                </button>
              );
            })}
            <button
              type="button"
              className={'lab-sample-btn tr-attack-btn' + (pick === INJECTION ? ' is-active' : '')}
              aria-pressed={pick === INJECTION}
              onClick={() => setPick(INJECTION)}
            >
              Prompt-injection attempt
            </button>
          </div>
        </div>
      </section>

      {pick === INJECTION ? <InjectionView inj={injection} /> : <TicketView t={ticket} settings={settings} />}

      <section className="tr-matrix-wrap" aria-label="Category confusion matrix">
        <div className="lab-label mono">
          All {benchmark.tickets} test tickets · true category (rows) vs suggested (columns)
        </div>
        <div className="tr-matrix-scroll" tabIndex={0} role="region" aria-label="Confusion matrix">
          <table className="tr-matrix">
            <thead className="mono">
              <tr>
                <th scope="col">
                  <span className="sr-only">True category</span>
                </th>
                {TRIAGE_CATEGORIES.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRIAGE_CATEGORIES.map((a) => (
                <tr key={a}>
                  <th scope="row" className="mono">
                    {a}
                  </th>
                  {TRIAGE_CATEGORIES.map((b) => {
                    const v = benchmark.confusion[a][b];
                    return (
                      <td
                        key={b}
                        className={'mono' + (a === b ? ' is-diag' : '')}
                        style={{ '--heat': v / max }}
                      >
                        {v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lab-strategy-hint mono">
          Caught most: {best} ({benchmark.confusion[best][best]}/{benchmark.category_counts[best]}). Caught
          least: {worst} ({benchmark.confusion[worst][worst]}/{benchmark.category_counts[worst]}).
        </p>
      </section>

      <aside className="lab-local-box" aria-label="Run ServiceDesk-AI locally">
        <div className="lab-local-head">
          <div>
            <div className="eyebrow">Reproduce Locally</div>
            <h2 className="lab-local-title disp">Run the Benchmark on Your Machine</h2>
          </div>
          <a href={experiment.repoUrl} target="_blank" rel="noopener noreferrer" className="lab-btn-primary">
            <span>GitHub Repository</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="lab-local-desc">
          These results come from the project&rsquo;s own embedder,{' '}
          <code className="mono">predict_knn()</code>, SLA table and injection guard, run as its benchmark
          runs them. The capture script, which also checks every prediction against the recorded benchmark, is
          in this site&rsquo;s repo at <code className="mono">scripts/lab/capture_helpdesk_triage.py</code>.
        </p>
        <pre
          className="lab-local-cmd mono"
          tabIndex={0}
          role="region"
          aria-label="Commands to run the benchmark"
        >
          {`git clone https://github.com/praneeth-hari/ServiceDesk-AI.git
cd ServiceDesk-AI && python3.11 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python -m app.scripts.benchmark_triage --methods hashing-knn`}
        </pre>
      </aside>
    </m.section>
  );
}
