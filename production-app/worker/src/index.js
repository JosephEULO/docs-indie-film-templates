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
import { csPlusRoutes, runLater } from './modules/csplus.js';
import { infoPageRoutes } from './modules/infopage.js';
import { slateRoutes } from './modules/slate.js';
import { editorRoutes } from './modules/editor.js';
import { entryRoutes } from './modules/entry.js';
import { storyRoutes } from './modules/story.js';
import { guideRoutes } from './modules/guide.js';
import { reviewRoutes } from './modules/review.js';
import { registryRoutes, runStamps } from './modules/registry.js';
import { breakdownRoutes } from './modules/breakdown.js';
import { scheduleRoutes } from './modules/schedule.js';
import { previsRoutes } from './modules/previs.js';
import { budgetsRoutes } from './modules/budgets.js';
import { castingRoutes } from './modules/casting.js';
import { readyRoutes } from './modules/ready.js';
import { postRoutes } from './modules/post.js';
import { filmAt, filmPage, marketingRoutes } from './modules/marketing.js';
import { distributionRoutes } from './modules/distribution.js';
import { obligationsRoutes } from './modules/obligations.js';
import { runFilms, sendOutRoutes } from './modules/sendout.js';
import { archiveRoutes } from './modules/archive.js';
import { festivalRoutes } from './modules/festivals.js';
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

const routes = [...authRoutes, ...studioRoutes, ...peopleRoutes, ...productionRoutes, ...adminRoutes, ...cotRoutes, ...moneyRoutes, ...csAddonRoutes, ...csPlusRoutes, ...infoPageRoutes, ...slateRoutes, ...editorRoutes, ...entryRoutes, ...storyRoutes, ...guideRoutes, ...reviewRoutes, ...registryRoutes, ...breakdownRoutes, ...scheduleRoutes, ...previsRoutes, ...budgetsRoutes, ...castingRoutes, ...readyRoutes, ...postRoutes, ...marketingRoutes, ...festivalRoutes, ...distributionRoutes, ...obligationsRoutes, ...sendOutRoutes, ...archiveRoutes, ...aiKeyRoutes, ...storyPlanRoutes, ...visionRoutes, ...bizSetupRoutes, ...studioListRoutes, ...homeRoutes, ...datesRoutes, ...activityRoutes, ...binderRoutes, ...deletionRoutes, ...safetyRoutes].map((r) => {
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

const failed = (e, path) => {
  if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status, SECURITY_HEADERS);
  console.log(JSON.stringify({ where: 'api', path, error: String(e?.message || e).slice(0, 300) }));
  return json({ error: 'Something went wrong. Please try again.' }, 500, SECURITY_HEADERS);
};
/**
 * An answer that can take minutes (a route marked `slow`: an AI service reading a script). A phone gives up on a request that stays quiet
 * for a minute, so a space goes out every few seconds until the answer is ready. The answer's own status can't be known when the first
 * space leaves, so it travels inside: { slow: status, data }. Spaces in front of JSON don't change how it's read. It carries on if the
 * person closes the app, so what they paid for is still kept.
 */
function slowly(work, ctx) {
  const enc = new TextEncoder(); let tick; let open = true;
  const body = new ReadableStream({
    start(c) {
      const send = (t) => { if (open) try { c.enqueue(enc.encode(t)); } catch { open = false; } };
      send(' '); tick = setInterval(() => send(' '), 10e3);
      const done = work.then(async (r) => send(JSON.stringify({ slow: r.status, data: await r.json() }))).catch(() => send('{"slow":500,"data":{"error":"Something went wrong. Please try again."}}'))
        .finally(() => { clearInterval(tick); if (open) { open = false; try { c.close(); } catch { /* they've gone */ } } });
      ctx?.waitUntil?.(done);
    },
    cancel() { open = false; clearInterval(tick); },
  });
  return new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const film = filmAt(env, url); if (film) return filmPage(env, request, film);   // a film's own page, for anyone
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not found', { status: 404 });
    }
    const found = match(request.method, url.pathname);
    if (!found) return json({ error: 'not_found' }, 404, SECURITY_HEADERS);
    try {
      const actor = await resolveActor(env, request);
      await needTerms(env, actor, request.method, url.pathname);
      if (found.route.slow) {
        const whole = new Request(request.url, { method: request.method, headers: request.headers, body: await request.text() });   // what was asked can't be read once an answer has started
        return slowly(Promise.resolve(found.route.handler({ env, request: whole, url, actor, params: found.params })).catch((e) => failed(e, url.pathname)), ctx);
      }
      const res = await found.route.handler({ env, request, url, actor, params: found.params });
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
      return res;
    } catch (e) {
      return failed(e, url.pathname);
    }
  },
  async scheduled(event, env, ctx) {
    if (event.cron === '*/10 * * * *') { ctx.waitUntil(runLater(env)); ctx.waitUntil(runFilms(env)); return; }   // call sheets waiting for their time, and films on their way
    ctx.waitUntil(runReminders(env));
    ctx.waitUntil(runDeletions(env));
    ctx.waitUntil(runStamps(env));
  },
};
