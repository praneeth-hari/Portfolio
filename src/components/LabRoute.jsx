import { useEffect, useState } from 'react';

/*
 * Loads the Systems Lab page on demand. Kept in a module variable (matching ProjectRoute.jsx)
 * so the router can preload it before a view transition starts.
 */
let Page = null;

export const loadLabPage = () =>
  Page
    ? Promise.resolve(Page)
    : import('./lab/LabPage.jsx').then((mod) => {
        Page = mod.default;
        return Page;
      });

export default function LabRoute({ experiment }) {
  const [, rerender] = useState(0);

  useEffect(() => {
    if (Page) return undefined;
    let live = true;
    loadLabPage().then(() => live && rerender((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  if (!Page) return <main id="main-content" tabIndex={-1} className="pj lab" aria-busy="true" />;
  return <Page experiment={experiment} />;
}
