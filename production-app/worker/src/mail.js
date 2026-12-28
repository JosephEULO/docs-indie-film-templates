// Outgoing email. Everything goes through the outbox table first; it is sent only while the Email module is on
// and a Brevo key is set (Brevo's free plan sends 300 a day). With email off, the app shows links to copy instead.
import { moduleOn } from './access.js';

export async function queueMail(env, { to, subject, body, kind, dedupeKey = null }) {
  await env.DB.prepare('insert or ignore into outbox (to_email, subject, body, kind, dedupe_key) values (?1, ?2, ?3, ?4, ?5)')
    .bind(to, subject, body, kind, dedupeKey).run();
}

export async function emailReady(env) {
  return Boolean(env.BREVO_API_KEY && env.MAIL_FROM) && (await moduleOn(env, 'email'));
}

/** Sends what's waiting, up to `max` messages. Returns how many went. */
export async function flushOutbox(env, max = 50) {
  if (!(await emailReady(env))) return 0;
  const rows = (await env.DB.prepare('select * from outbox where sent_at is null and error is null order by id limit ?1').bind(max).all()).results;
  let sent = 0;
  for (const m of rows) {
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: env.MAIL_FROM, name: env.MAIL_FROM_NAME || 'IFC Production Workflow' },
          to: [{ email: m.to_email }], subject: m.subject, textContent: m.body,
        }),
      });
      if (!res.ok) throw new Error(`Brevo answered ${res.status}`);
      await env.DB.prepare('update outbox set sent_at = ?2 where id = ?1').bind(m.id, new Date().toISOString()).run();
      sent++;
    } catch (e) {
      await env.DB.prepare('update outbox set error = ?2 where id = ?1').bind(m.id, String(e.message).slice(0, 200)).run();
    }
  }
  return sent;
}

export const appLink = (env, hash) => `${String(env.APP_URL || '').replace(/\/$/, '')}/#${hash}`;
