/*
 * Registry and curated sample queries for THE SYSTEMS LAB.
 * Every result, score and latency shown in an experiment is a recorded output of the real system
 * (see each experiment's snapshot JSON in src/data/); nothing is generated in the browser.
 */
export const LAB_EXPERIMENTS = [
  {
    id: 'billguard',
    number: '01',
    title: 'BillGuard',
    subtitle: 'Hospital & pharmacy bill auditor: OCR, medicine matching and deterministic price rules',
    summary:
      'Pick a synthetic bill with a planted error and inspect what the real pipeline found: every line it read, every flag it raised, and the evidence and formula behind each one.',
    repoUrl: 'https://github.com/praneeth-hari/BillGuard',
    tags: ['RapidOCR', 'Fuzzy matching', 'NPPA ceiling prices', 'Rules engine'],
    badge: 'Recorded Pipeline Run',
    featured: true
  },
  {
    id: 'statement-iq',
    number: '02',
    title: 'Statement IQ',
    subtitle: 'Bank statement intelligence: OCR, balance-chain reconciliation and per-field confidence',
    summary:
      'Open a phone-photo scan of a synthetic bank statement and see every field the pipeline read, which ones it sent to a human, and how that compares with the answer key, misses included.',
    repoUrl: 'https://github.com/praneeth-hari/Bank-Statement-Intelligence',
    tags: ['RapidOCR', 'Reconciliation', 'Confidence scoring', 'Human review'],
    badge: 'Recorded Pipeline Run'
  },
  {
    id: 'helpdesk-triage',
    number: '03',
    title: 'Helpdesk Triage',
    subtitle: 'ServiceDesk-AI: similarity-weighted kNN triage, SLA targets and a prompt-injection guard',
    summary:
      'Pick an IT ticket and see the category and priority the shipped triage suggests, the five resolved tickets that voted for it, the SLA it would start, and the answer key, wrong calls included.',
    repoUrl: 'https://github.com/praneeth-hari/ServiceDesk-AI',
    tags: ['Hashing embeddings', 'kNN voting', 'Business-hours SLA', 'Injection guard'],
    badge: 'Recorded Benchmark'
  },
  {
    id: 'agent-tracer',
    number: '04',
    title: 'Agent Tracer',
    subtitle: 'AI-Observability-Platform: OpenTelemetry traces of a LangGraph agent, redacted at the gateway',
    summary:
      'Follow one agent run span by span and compare what the agent sent with what the tracing backend stored: secret attributes dropped, emails, cards and phone numbers masked, and the rule that did each.',
    repoUrl: 'https://github.com/praneeth-hari/AI-Observability-Platform',
    tags: ['OpenTelemetry', 'LangGraph', 'Collector redaction', 'Langfuse'],
    badge: 'Recorded Trace Capture'
  },
  {
    id: 'rag-playground',
    number: '05',
    title: 'RAG Playground',
    subtitle: 'Dense Vector Search vs. Hybrid BM25 + RRF + Cross-Encoder Reranking',
    summary:
      'Inspect recorded snapshots comparing dense semantic retrieval and two-stage hybrid reranking on FastAPI documentation chunks, examine separated scoring systems, and review the MIN_SCORE refusal gate.',
    repoUrl: 'https://github.com/praneeth-hari/Evaluated-Docs-Assistant',
    tags: ['PostgreSQL + pgvector', 'BM25 + RRF', 'BAAI/bge-small-en-v1.5', 'BAAI/bge-reranker-base'],
    badge: 'Recorded Benchmark'
  }
];

/* BillGuard experiment: how each sample bill and each check is named on screen. */
export const BILLGUARD_SCENARIOS = {
  clean: { label: 'Clean bill', note: 'No planted error: should raise no overcharge' },
  above_mrp: { label: 'Above MRP', note: 'One medicine charged above its MRP' },
  arithmetic_line: { label: 'Arithmetic error', note: 'One line amount does not equal qty × price' },
  duplicate: { label: 'Duplicate line', note: 'The same medicine and batch billed twice' },
  ceiling_price: { label: 'Ceiling price', note: 'One NPPA-scheduled medicine priced above its ceiling' }
};

export const BILLGUARD_CHECKS = {
  arithmetic: 'Arithmetic',
  above_mrp: 'Above MRP',
  ceiling_price: 'NPPA ceiling price',
  duplicate: 'Duplicate',
  generic_saving: 'Generic saving',
  expiry: 'Expiry'
};

export const BILLGUARD_SEVERITY = {
  overcharge: 'Overcharge',
  review: 'Review',
  couldnt_verify: "Couldn't verify",
  info: 'Info'
};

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

/* Statement IQ experiment */
export const STATEMENT_LAYOUTS = {
  modern_zebra: 'Zebra rows',
  drcr_single_amount: 'Single amount column (Dr/Cr)',
  classic_grid: 'Classic grid',
  wrapped_two_date: 'Two dates, wrapped text'
};

export const STATEMENT_FIELDS = {
  date: 'Date',
  value_date: 'Value date',
  description: 'Description',
  ref: 'Reference',
  debit: 'Debit',
  credit: 'Credit',
  balance: 'Balance',
  bank_name: 'Bank name',
  account_holder: 'Account holder',
  account_number: 'Account number',
  ifsc: 'IFSC',
  branch: 'Branch',
  period_start: 'Period start',
  period_end: 'Period end',
  opening_balance: 'Opening balance',
  closing_balance: 'Closing balance',
  currency: 'Currency'
};

/* Dates and money: the fields a wrong value costs most in. */
export const STATEMENT_FINANCIAL = [
  'date',
  'value_date',
  'debit',
  'credit',
  'balance',
  'opening_balance',
  'closing_balance'
];

/* Helpdesk Triage experiment */
export const TRIAGE_CATEGORIES = ['network', 'hardware', 'software', 'access', 'email', 'other'];
