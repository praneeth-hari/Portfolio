/*
 * Registry and curated sample queries for THE SYSTEMS LAB.
 * All retrieval results, scores, and latencies are fetched live from the backend.
 */
export const LAB_EXPERIMENTS = [
  {
    id: 'rag-playground',
    number: '01',
    title: 'RAG Playground',
    subtitle: 'Dense Vector Search vs. Hybrid BM25 + RRF + Cross-Encoder Reranking',
    summary:
      'Inspect recorded snapshots comparing dense semantic retrieval and two-stage hybrid reranking on FastAPI documentation chunks, examine separated scoring systems, and review the MIN_SCORE refusal gate.',
    repoUrl: 'https://github.com/praneeth-hari/Evaluated-Docs-Assistant',
    tags: ['PostgreSQL + pgvector', 'BM25 + RRF', 'BAAI/bge-small-en-v1.5', 'BAAI/bge-reranker-base']
  }
];

export const STRATEGIES = [
  {
    id: 'compare',
    label: 'Compare Side-by-Side',
    shortLabel: 'Compare',
    description:
      'Displays recorded Vector Search and Hybrid BM25 + RRF + Cross-Encoder Reranking snapshots side-by-side for the selected query.'
  },
  {
    id: 'vector',
    label: 'Vector Search',
    shortLabel: 'Vector',
    description:
      'Displays the recorded single-stage cosine similarity snapshot over pgvector HNSW embeddings (BAAI/bge-small-en-v1.5).'
  },
  {
    id: 'hybrid-bm25-rerank',
    label: 'Hybrid + Rerank',
    shortLabel: 'Hybrid + Rerank',
    description:
      'Displays the recorded Reciprocal Rank Fusion (BM25 + pgvector, pool=50) + BAAI/bge-reranker-base cross-encoder snapshot.'
  }
];

export const SAMPLE_QUESTIONS = [
  {
    label: 'Pydantic body validation',
    query: 'How does FastAPI validate request bodies with Pydantic?',
    note: 'Shows rank promotion from cross-encoder reranking'
  },
  {
    label: 'Dependency injection',
    query: 'How does dependency injection with Depends work in FastAPI?',
    note: 'Multi-concept query across tutorial sections'
  },
  {
    label: 'Background tasks',
    query: 'How do you run background tasks after returning a response in FastAPI?',
    note: 'Specific API symbol + workflow query'
  },
  {
    label: 'Middleware & CORS',
    query: 'How do I configure CORS middleware in FastAPI?',
    note: 'Exact keyword + semantic overlap'
  },
  {
    label: 'Out-of-scope (Refusal Gate)',
    query: 'What is the capital of France?',
    note: 'Triggers MIN_SCORE < 0.60 refusal gate'
  }
];
