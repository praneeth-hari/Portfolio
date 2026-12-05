import { m, useReducedMotion } from 'framer-motion';
import { LAB_EXPERIMENTS } from '../../data/lab.js';
import { goHome, openLab } from '../../route.js';
import RagPlayground from './RagPlayground.jsx';

export default function LabPage({ experiment = 'index' }) {
  const reduce = useReducedMotion();
  const active = LAB_EXPERIMENTS.find((e) => e.id === experiment);
  const isIndex = !active;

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
              <h1 className="lab-title disp">Interactive Architecture Experiments</h1>
              <p className="lab-lead">
                Hands-on technical explorations backed by genuine recorded outputs from real local systems,
                measured latencies, and zero fabricated metrics. Built so engineers and recruiters can inspect
                how retrieval pipelines behave under real inputs.
              </p>
            </header>

            <div className="lab-grid" aria-label="Available experiments">
              {LAB_EXPERIMENTS.map((exp) => (
                <article className="lab-exp-card" key={exp.id}>
                  <div className="lab-exp-meta mono">
                    <span>{exp.number} / Experiment</span>
                    <span>Recorded Benchmark</span>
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
          <RagPlayground experiment={active} />
        )}
      </div>
    </main>
  );
}
