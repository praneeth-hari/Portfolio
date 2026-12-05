// refreshing (F5) on a case-study page goes back to the home page; shared links still open the case study
try {
  const nav = performance.getEntriesByType('navigation')[0];
  if (nav && nav.type === 'reload' && /^#\/project\//.test(window.location.hash)) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
} catch {
  /* ignore */
}

/*
 * Tiny hash router:
 *   "#/project/<slug>"      -> case-study page
 *   "#/lab"                 -> Systems Lab landing page
 *   "#/lab/<experiment>"    -> Systems Lab experiment (e.g. rag-playground)
 *   anything else           -> home page
 * (No router library needed.)
 */
export const getProjectSlug = () => {
  const m = window.location.hash.match(/^#\/project\/([\w-]+)/);
  return m ? m[1] : null;
};

export const getLabExperiment = () => {
  const h = window.location.hash;
  if (h === '#/lab' || h === '#/lab/') return 'index';
  const m = h.match(/^#\/lab\/([\w-]+)/);
  return m ? m[1] : null;
};

export const getRoute = () => {
  const slug = getProjectSlug();
  if (slug) return { view: 'project', slug, experiment: null };
  const experiment = getLabExperiment();
  if (experiment) return { view: 'lab', slug: null, experiment };
  return { view: 'home', slug: null, experiment: null };
};

// the card image the user clicked, so the page transition can morph it into the case-study cover
let sharedElement = null;
export const consumeSharedElement = () => {
  const el = sharedElement;
  sharedElement = null;
  return el;
};

export function openProject(slug, fromElement = null) {
  window.__homeY = window.scrollY; // so "back" returns to the same spot
  sharedElement = fromElement;
  window.location.hash = '#/project/' + slug;
}

export function openLab(experiment = '') {
  if (!getProjectSlug() && !getLabExperiment()) {
    window.__homeY = window.scrollY;
  }
  sharedElement = null;
  window.location.hash = experiment && experiment !== 'index' ? '#/lab/' + experiment : '#/lab';
}

// leave a project page; optionally scroll to a home-page section afterwards
export function goHome(sectionId) {
  window.__pendingScroll = sectionId || null;
  const url = window.location.pathname + window.location.search;
  window.history.pushState(null, '', url);
  window.dispatchEvent(new Event('app:route'));
}

export function onRouteChange(cb) {
  window.addEventListener('hashchange', cb);
  window.addEventListener('popstate', cb);
  window.addEventListener('app:route', cb);
  return () => {
    window.removeEventListener('hashchange', cb);
    window.removeEventListener('popstate', cb);
    window.removeEventListener('app:route', cb);
  };
}
