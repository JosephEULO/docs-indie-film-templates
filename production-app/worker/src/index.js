// The IFC Production Workflow Worker: the /api routes, the daily reminder run, and the React app's files.
import { json, HttpError } from './lib.js';
import { authRoutes, resolveActor } from './modules/auth.js';
import { studioRoutes } from './modules/studios.js';
import { peopleRoutes } from './modules/people.js';
import { productionRoutes } from './modules/production.js';
import { adminRoutes, runReminders } from './modules/admin.js';
import { cotRoutes } from './modules/cot.js';
import { moneyRoutes } from './modules/money.js';
import { csAddonRoutes } from './modules/csaddons.js';
import { editorRoutes } from './modules/editor.js';
import { entryRoutes } from './modules/entry.js';
import { storyRoutes } from './modules/story.js';
import { guideRoutes } from './modules/guide.js';
import { aiKeyRoutes } from './modules/aikeys.js';
import { storyPlanRoutes } from './modules/storyplan.js';
import { visionRoutes } from './modules/vision.js';
import { bizSetupRoutes } from './modules/bizsetup.js';
import { studioListRoutes } from './modules/studiolist.js';
import { homeRoutes } from './modules/home.js';
import { datesRoutes } from './modules/dates.js';
import { activityRoutes } from './modules/activity.js';
import { binderRoutes } from './modules/binder.js';
import { deletionRoutes, runDeletions } from './modules/deletion.js';
import { safetyRoutes, needTerms } from './modules/safety.js';

const routes = [...authRoutes, ...studioRoutes, ...peopleRoutes, ...productionRoutes, ...adminRoutes, ...cotRoutes, ...moneyRoutes, ...csAddonRoutes, ...editorRoutes, ...entryRoutes, ...storyRoutes, ...guideRoutes, ...aiKeyRoutes, ...storyPlanRoutes, ...visionRoutes, ...bizSetupRoutes, ...studioListRoutes, ...homeRoutes, ...datesRoutes, ...activityRoutes, ...binderRoutes, ...deletionRoutes, ...safetyRoutes].map((r) => {
  const keys = [];
  const re = new RegExp('^' + r.path.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  return { ...r, re, keys };
});

function match(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not found', { status: 404 });
    }
    const found = match(request.method, url.pathname);
    if (!found) return json({ error: 'not_found' }, 404, SECURITY_HEADERS);
    try {
      const actor = await resolveActor(env, request);
      await needTerms(env, actor, request.method, url.pathname);
      const res = await found.route.handler({ env, request, url, actor, params: found.params });
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
      return res;
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status, SECURITY_HEADERS);
      console.log(JSON.stringify({ where: 'api', path: url.pathname, error: String(e?.message || e).slice(0, 300) }));
      return json({ error: 'Something went wrong. Please try again.' }, 500, SECURITY_HEADERS);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env));
    ctx.waitUntil(runDeletions(env));
  },
};
