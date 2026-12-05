import { SAMPLE_QUESTIONS, STRATEGIES } from '../../data/lab.js';

export default function RetrievalControls({
  selectedQuery,
  onSelectQuery,
  strategy,
  onStrategyChange,
  k,
  onKChange
}) {
  const activeSample = SAMPLE_QUESTIONS.find((q) => q.query === selectedQuery) || SAMPLE_QUESTIONS[0];

  return (
    <section className="lab-controls" aria-label="Recorded query and retrieval strategy controls">
      <div className="lab-samples">
        <span className="lab-label mono">Recorded benchmark queries</span>
        <div className="lab-sample-row">
          {SAMPLE_QUESTIONS.map((item) => {
            const active = selectedQuery === item.query;
            return (
              <button
                key={item.label}
                type="button"
                className={'lab-sample-btn' + (active ? ' is-active' : '')}
                aria-pressed={active}
                title={item.note}
                onClick={() => onSelectQuery(item.query)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="lab-query-display">
        <div className="lab-query-display-head mono">
          <span>Inspected Query</span>
          <span>{activeSample.note}</span>
        </div>
        <p className="lab-query-text">&ldquo;{selectedQuery}&rdquo;</p>
      </div>

      <div className="lab-strategy-bar">
        <div className="lab-strategy-group" role="group" aria-label="Retrieval strategy view">
          {STRATEGIES.map((s) => {
            const selected = strategy === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                className={'lab-tab' + (selected ? ' is-active' : '')}
                onClick={() => onStrategyChange(s.id)}
                title={s.description}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="lab-k-wrap">
          <label htmlFor="rag-k-select" className="lab-label mono">
            Display Top-K
          </label>
          <select
            id="rag-k-select"
            className="lab-select mono"
            value={k}
            onChange={(e) => onKChange(Number(e.target.value))}
            aria-describedby="rag-topk-note"
          >
            <option value={3}>3</option>
            <option value={5}>5</option>
          </select>
        </div>
      </div>

      <p id="rag-topk-note" className="lab-topk-note mono">
        All 5 snapshots were captured at k=5. Switching strategies or Display Top-K filters the recorded
        chunks only; latency figures remain the original k=5 measurements.
      </p>
    </section>
  );
}
