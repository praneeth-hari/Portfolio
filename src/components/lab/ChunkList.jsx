import { useState } from 'react';

function ChunkCard({ item, baselineRankMap }) {
  const [expanded, setExpanded] = useState(false);
  const content = item.content || '';
  const isLong = content.length > 320;
  const preview = isLong && !expanded ? content.slice(0, 320).trimEnd() + '…' : content;

  let deltaLabel = null;
  let deltaTone = '';
  if (baselineRankMap) {
    const baseRank = baselineRankMap.get(item.chunk_id);
    if (baseRank === undefined) {
      deltaLabel = 'New in top-k';
      deltaTone = 'is-new';
    } else if (baseRank > item.index) {
      deltaLabel = `↑ ${baseRank - item.index} vs vector`;
      deltaTone = 'is-up';
    } else if (baseRank < item.index) {
      deltaLabel = `↓ ${item.index - baseRank} vs vector`;
      deltaTone = 'is-down';
    } else {
      deltaLabel = 'Same rank';
      deltaTone = 'is-same';
    }
  }

  return (
    <article className="lab-chunk">
      <header className="lab-chunk-head">
        <div className="lab-chunk-title-row">
          <span className="lab-rank mono">#{item.index}</span>
          <h4 className="lab-chunk-title">{item.title || 'Untitled section'}</h4>
          {deltaLabel && <span className={'lab-delta mono ' + deltaTone}>{deltaLabel}</span>}
        </div>
        {item.heading_path && <div className="lab-chunk-heading">{item.heading_path}</div>}
        <div className="lab-chunk-path mono">{item.source_path}</div>
      </header>

      <div className="lab-scores mono" aria-label="Separated retrieval scores and ranks">
        {item.vector_score !== null && item.vector_score !== undefined && (
          <span className="lab-score-pill">
            <span className="lab-score-k">Vector cosine</span>
            <span className="lab-score-v">{item.vector_score.toFixed(4)}</span>
          </span>
        )}
        {item.rrf_score !== null && item.rrf_score !== undefined && (
          <span className="lab-score-pill">
            <span className="lab-score-k">RRF fusion</span>
            <span className="lab-score-v">{item.rrf_score.toFixed(6)}</span>
          </span>
        )}
        {item.rerank_score !== null && item.rerank_score !== undefined && (
          <span className="lab-score-pill is-accent">
            <span className="lab-score-k">Cross-encoder</span>
            <span className="lab-score-v">{item.rerank_score.toFixed(6)}</span>
          </span>
        )}
      </div>

      {(item.vector_rank || item.bm25_rank || item.rerank_rank) && (
        <div className="lab-ranks mono">
          {item.vector_rank !== null && item.vector_rank !== undefined && (
            <span>Vector rank #{item.vector_rank}</span>
          )}
          {item.bm25_rank !== null && item.bm25_rank !== undefined && (
            <span>BM25 rank #{item.bm25_rank}</span>
          )}
          {item.rerank_rank !== null && item.rerank_rank !== undefined && (
            <span>Rerank #{item.rerank_rank}</span>
          )}
        </div>
      )}

      <div className="lab-chunk-body">
        <pre className="lab-chunk-text">{preview}</pre>
        {isLong && (
          <button
            type="button"
            className="lab-expand-btn mono"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Show less' : `Show full chunk (${content.length} chars)`}
          </button>
        )}
      </div>
    </article>
  );
}

export default function ChunkList({
  results,
  baselineResults = null,
  emptyMessage = 'No chunks retrieved.'
}) {
  if (!results || results.length === 0) {
    return <p className="lab-empty-list">{emptyMessage}</p>;
  }

  const baselineRankMap = baselineResults ? new Map(baselineResults.map((r) => [r.chunk_id, r.index])) : null;

  return (
    <div className="lab-chunk-list">
      {results.map((item) => (
        <ChunkCard key={`${item.index}-${item.chunk_id}`} item={item} baselineRankMap={baselineRankMap} />
      ))}
    </div>
  );
}
