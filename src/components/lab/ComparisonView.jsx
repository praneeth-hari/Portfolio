import ChunkList from './ChunkList.jsx';

export function StrategySummary({ title, subtitle, response }) {
  const { latency_ms: lat, would_refuse: refused, top_vector_score: topV, top_rerank_score: topR } = response;

  return (
    <div className="lab-strategy-summary">
      <div className="lab-summary-top">
        <div>
          <h3 className="lab-col-title disp">{title}</h3>
          <p className="lab-col-sub">{subtitle}</p>
        </div>
        <span className={'lab-gate mono ' + (refused ? 'is-refuse' : 'is-pass')}>
          {refused ? 'Refusal Gate: Triggered' : 'Refusal Gate: Passed'}
        </span>
      </div>

      <div className="lab-metrics mono">
        <div>
          <span className="lab-metric-k">Candidate</span>
          <span className="lab-metric-v">{lat.candidate_retrieval.toFixed(2)} ms</span>
        </div>
        {lat.rerank !== null && lat.rerank !== undefined && (
          <div>
            <span className="lab-metric-k">Cross-encoder</span>
            <span className="lab-metric-v">{lat.rerank.toFixed(2)} ms</span>
          </div>
        )}
        <div>
          <span className="lab-metric-k">Strategy total</span>
          <span className="lab-metric-v">{lat.total.toFixed(2)} ms</span>
        </div>
        <div>
          <span className="lab-metric-k">Top vector</span>
          <span className="lab-metric-v">{topV !== null && topV !== undefined ? topV.toFixed(4) : '—'}</span>
        </div>
        {topR !== null && topR !== undefined && (
          <div>
            <span className="lab-metric-k">Top rerank</span>
            <span className="lab-metric-v">{topR.toFixed(6)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ComparisonView({ comparison }) {
  const { vector, hybrid_rerank: hybridRerank, total_latency_ms: totalMs } = comparison;

  return (
    <section className="lab-compare" aria-label="Side-by-side retrieval comparison">
      <div className="lab-compare-bar mono">
        <span>Side-by-side retrieval comparison</span>
        <span>End-to-end compare latency: {totalMs.toFixed(2)} ms</span>
      </div>

      <div className="lab-compare-grid">
        <div className="lab-compare-col">
          <StrategySummary
            title="Vector Search"
            subtitle="pgvector cosine similarity (BAAI/bge-small-en-v1.5)"
            response={vector}
          />
          <ChunkList results={vector.results} />
        </div>

        <div className="lab-compare-col">
          <StrategySummary
            title="Hybrid + Cross-Encoder"
            subtitle="BM25 + Vector RRF (pool=50) -> BAAI/bge-reranker-base"
            response={hybridRerank}
          />
          <ChunkList results={hybridRerank.results} baselineResults={vector.results} />
        </div>
      </div>
    </section>
  );
}
