import { m, useReducedMotion } from 'framer-motion';
import { LAB_EXPERIMENTS } from '../../data/lab.js';
import { goHome, openLab } from '../../route.js';
import RagPlayground from './RagPlayground.jsx';
import BillGuardDemo from './BillGuardDemo.jsx';
import StatementIqDemo from './StatementIqDemo.jsx';
import TriageDemo from './TriageDemo.jsx';
import AgentTracerDemo from './AgentTracerDemo.jsx';

const EXPERIMENT_VIEWS = {
  billguard: BillGuardDemo,
  'statement-iq': StatementIqDemo,
  'helpdesk-triage': TriageDemo,
  'agent-tracer': AgentTracerDemo,
  'rag-playground': RagPlayground
};

const SOURCE_REPOS = new Set(LAB_EXPERIMENTS.map((e) => e.repoUrl)).size;

export default function LabPage({ experiment = 'index' }) {
  const reduce = useReducedMotion();
  const active = LAB_EXPERIMENTS.find((e) => e.id === experiment);
  const isIndex = !active;
  const ExperimentView = active ? EXPERIMENT_VIEWS[active.id] || RagPlayground : null;

  return (
    <main id="main-content" tabIndex={-1} className="pj lab">
      <div className="wrap">
        <div className="lab-topbar">
          <button
            type="button"
            className="pj-back lab-back"
            data-magnetic
            onClick={() => (isIndex ? goHome() : openLab())}
          >
            <span aria-hidden="true">←</span>
            <span>{isIndex ? 'Back to portfolio' : 'Systems Lab'}</span>
          </button>

          {!isIndex && (
            <button type="button" className="lab-crumb-link mono" onClick={() => goHome()}>
              Portfolio
            </button>
          )}
        </div>

        {isIndex ? (
          <m.section
            className="lab-landing"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="lab-head">
              <div className="eyebrow">The Systems Lab</div>
              <h1 className="lab-title disp">
                Don&rsquo;t read about my AI systems. <span className="lab-title-accent">Inspect them.</span>
              </h1>
              <p className="lab-lead">
                Hands-on experiments built from my open-source projects. Every result is a genuine recorded
                output from the real system, with measured latencies and zero fabricated metrics, so engineers
                and recruiters can see how each pipeline behaves on real inputs.
              </p>
              <ul className="lab-counts" aria-label="Lab at a glance">
                <li>
                  <b className="disp">{LAB_EXPERIMENTS.length}</b>
                  <span className="mono">Experiments</span>
                </li>
                <li>
                  <b className="disp">{SOURCE_REPOS}</b>
                  <span className="mono">Source repos</span>
                </li>
                <li>
                  <b className="disp">0</b>
                  <span className="mono">Fabricated metrics</span>
                </li>
              </ul>
            </header>

            <div className="lab-grid" aria-label="Available experiments">
              {LAB_EXPERIMENTS.map((exp) => (
                <article className={'lab-exp-card' + (exp.featured ? ' is-featured' : '')} key={exp.id}>
                  <div className="lab-exp-meta mono">
                    <span>{exp.number} / Experiment</span>
                    <span>{exp.badge}</span>
                  </div>
                  <h2 className="lab-exp-title disp">{exp.title}</h2>
                  <p className="lab-exp-sub">{exp.subtitle}</p>
                  <p className="lab-exp-desc">{exp.summary}</p>
                  <ul className="lab-tags mono" aria-label="Technologies used">
                    {exp.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                  <div className="lab-exp-actions">
                    <button type="button" className="lab-btn-primary" onClick={() => openLab(exp.id)}>
                      <span>Open Experiment</span>
                      <span aria-hidden="true">→</span>
                    </button>
                    <a
                      href={exp.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lab-btn-ghost mono"
                    >
                      Source Repo ↗
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </m.section>
        ) : (
          <ExperimentView experiment={active} />
        )}
      </div>
    </main>
  );
}
