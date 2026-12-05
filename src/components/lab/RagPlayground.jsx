import { useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { SAMPLE_QUESTIONS, STRATEGIES } from '../../data/lab.js';
import ragSnapshots from '../../data/ragSnapshots.json';
import RetrievalControls from './RetrievalControls.jsx';
import ChunkList from './ChunkList.jsx';
import ComparisonView, { StrategySummary } from './ComparisonView.jsx';

export default function RagPlayground({ experiment }) {
  const reduce = useReducedMotion();
  const [selectedQuery, setSelectedQuery] = useState(SAMPLE_QUESTIONS[0].query);
  const [strategy, setStrategy] = useState('compare');
  const [k, setK] = useState(5);

  const { health, snapshots } = ragSnapshots;
  const rawCompare = snapshots[selectedQuery];

  const slicedCompare = rawCompare
    ? {
        ...rawCompare,
        k,
        vector: {
          ...rawCompare.vector,
          results: rawCompare.vector.results.slice(0, k)
        },
        hybrid_rerank: {
          ...rawCompare.hybrid_rerank,
          results: rawCompare.hybrid_rerank.results.slice(0, k)
        }
      }
    : null;

  const selectedStrategyMeta = STRATEGIES.find((s) => s.id === strategy);
  const singleResponse =
    slicedCompare && strategy !== 'compare'
      ? strategy === 'vector'
        ? slicedCompare.vector
        : slicedCompare.hybrid_rerank
      : null;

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
          Scores are kept in their native scales — cosine similarity, Reciprocal Rank Fusion (RRF), and
          cross-encoder logits (sigmoid) are never collapsed into a single number.
        </p>
      </header>

      <div className="lab-recorded-banner" role="note">
        <div className="lab-recorded-badge mono">
          <span className="lab-health-dot is-ok" aria-hidden="true" />
          <span>Recorded Local Benchmark (Static Snapshot · Not a Live Query)</span>
        </div>
        <div className="lab-recorded-meta mono">
          <span>
            Corpus: {health.total_documents} FastAPI docs · {health.total_chunks} chunks
          </span>
          <span>Embedder: BAAI/bge-small-en-v1.5</span>
          <span>Reranker: BAAI/bge-reranker-base (CPU, warm)</span>
          <span>MIN_SCORE: {health.min_score}</span>
        </div>
      </div>

      <RetrievalControls
        selectedQuery={selectedQuery}
        onSelectQuery={setSelectedQuery}
        strategy={strategy}
        onStrategyChange={setStrategy}
        k={k}
        onKChange={setK}
      />

      {selectedStrategyMeta && <p className="lab-strategy-hint mono">{selectedStrategyMeta.description}</p>}

      <div className="lab-results">
        {!slicedCompare && (
          <div className="lab-state-box is-empty">
            <div>
              <strong>No recorded snapshot found</strong>
              <p>Select one of the recorded benchmark queries above to inspect its retrieval output.</p>
            </div>
          </div>
        )}

        {slicedCompare && strategy === 'compare' && <ComparisonView comparison={slicedCompare} />}

        {slicedCompare && strategy !== 'compare' && singleResponse && (
          <section className="lab-single" aria-label="Recorded retrieval results">
            <StrategySummary
              title={
                singleResponse.strategy === 'vector' ? 'Vector Search' : 'Hybrid BM25 + RRF + Cross-Encoder'
              }
              subtitle={
                singleResponse.strategy === 'vector'
                  ? 'pgvector cosine similarity (BAAI/bge-small-en-v1.5)'
                  : 'BM25 + Vector RRF (pool=50) -> BAAI/bge-reranker-base'
              }
              response={singleResponse}
            />
            <ChunkList results={singleResponse.results} />
          </section>
        )}
      </div>

      <aside className="lab-local-box" aria-label="Run the backend locally">
        <div className="lab-local-head">
          <div>
            <div className="eyebrow">Reproduce Locally</div>
            <h2 className="lab-local-title disp">Run Evaluated-Docs-Assistant on Your Machine</h2>
          </div>
          <a href={experiment.repoUrl} target="_blank" rel="noopener noreferrer" className="lab-btn-primary">
            <span>GitHub Repository</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="lab-local-desc">
          These snapshots were captured directly from the FastAPI{' '}
          <code className="mono">POST /retrieve/compare</code> endpoint running locally against PostgreSQL +
          pgvector. Clone the repository to test custom queries or answer generation with Ollama:
        </p>
        <pre className="lab-local-cmd mono">
          {`git clone https://github.com/praneeth-hari/Evaluated-Docs-Assistant.git
cd Evaluated-Docs-Assistant
docker compose up -d
uvicorn app.main:app --host 127.0.0.1 --port 8001`}
        </pre>
      </aside>
    </m.section>
  );
}
