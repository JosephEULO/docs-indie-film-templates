// The bar of pages along the bottom of a project (module 'pages'). The icons are drawn for this app.
import { useEffect } from 'react';
import './PageBar.css';
import { PAGES } from '../lib/pages.js';

const ICONS = {
  story: <><path d="M4 4h16v11l-5 5H4z" /><path d="M20 15h-5v5M8 9h8M8 13h4" /></>,
  prep: <><rect x="4" y="3.5" width="16" height="17" rx="1.5" /><path d="M4 8h16M4 12.5h16M4 17h16M9 3.5v17" /></>,
  shoot: <><path d="M3.5 10.5h17v9h-17zM3.8 10.3 3 6.6l16.6-3.4.8 3.6z" /><path d="m8 5.6 2.4 3.2M13 4.6l2.4 3.2" /></>,
  post: <><path d="M3 8h7v8H3zM14 8h7v8h-7z" /><path d="M12 4v16" strokeDasharray="2.2 2.2" /></>,
  delivery: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="7.2" r="1.5" /><circle cx="16.2" cy="14.4" r="1.5" /><circle cx="7.8" cy="14.4" r="1.5" /></>,
};

/** `href(pageId)` gives each page's address, or null when it can't be opened from here (an idea that isn't a project yet). */
export default function PageBar({ current, href }) {
  useEffect(() => { document.body.classList.add('has-bar'); return () => document.body.classList.remove('has-bar'); }, []);
  return (
    <nav className="pagebar" aria-label="Pages">
      <ol>{PAGES.map((p) => {
        const inside = <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[p.id]}</svg>{p.label}</>;
        const to = href(p.id);
        return <li key={p.id}>{to ? <a href={to} aria-current={p.id === current ? 'page' : undefined}>{inside}</a> : <span className="p" aria-disabled="true" title="Opens once this is a project">{inside}</span>}</li>;
      })}</ol>
    </nav>
  );
}
