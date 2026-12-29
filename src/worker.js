import PostalMime from 'postal-mime';
import * as tiger from './tiger.js';

const DOMAIN = 'takamail.dpdns.org';
const TTL = 3600_000;

const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

const local = () => {
  const a = ['quiet', 'swift', 'dark', 'neon', 'lunar', 'iron', 'velvet', 'crisp'];
  const b = ['otter', 'falcon', 'ember', 'orbit', 'cider', 'raven', 'comet', 'cedar'];
  const r = x => x[Math.floor(Math.random() * x.length)];
  return `${r(a)}-${r(b)}-${Math.floor(Math.random() * 9000 + 1000)}`;
};

export default {
  // ---- 受信 ----
  async email(message, env) {
    const to = message.to.toLowerCase().trim();
    const known = await env.DB.prepare('SELECT 1 FROM addresses WHERE addr=?').bind(to).first();
    if (!known) return;
    if (message.rawSize > 2_097_152) return;

    const p = await PostalMime.parse(message.raw);
    const html = (p.html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<base[^>]*>/gi, '');

    await env.DB.prepare(
      `INSERT INTO mails (id,addr,from_name,from_addr,subject,text,html,created_at)
       VALUES (?,?,?,?,?,?,?,?)`
    ).bind(
      crypto.randomUUID(), to,
      p.from?.name || '', p.from?.address || message.from,
      p.subject || '(件名なし)', p.text || '', html, Date.now()
    ).run();
  },

  // ---- API ----
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;

    try {
      if (p === '/api/address' && req.method === 'POST') {
        const { name } = await req.json().catch(() => ({}));
        const l = (name || local()).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32) || local();
        const addr = `${l}@${DOMAIN}`;
        await env.DB.prepare('INSERT OR IGNORE INTO addresses (addr,created_at) VALUES (?,?)')
          .bind(addr, Date.now()).run();
        return json({ addr });
      }

      if (p === '/api/mails') {
        const addr = (url.searchParams.get('addr') || '').toLowerCase();
        const { results } = await env.DB.prepare(
          `SELECT id,from_name,from_addr,subject,created_at FROM mails
           WHERE addr=? ORDER BY created_at DESC LIMIT 50`
        ).bind(addr).all();
        return json({ mails: results });
      }

      const m = p.match(/^\/api\/mail\/([\w-]+)$/);
      if (m) {
        const row = await env.DB.prepare('SELECT * FROM mails WHERE id=?').bind(m[1]).first();
        return row ? json(row) : json({ error: 'not found' }, 404);
      }

      const d = p.match(/^\/api\/address\/(.+)$/);
      if (d && req.method === 'DELETE') {
        await env.DB.batch([
          env.DB.prepare('DELETE FROM mails WHERE addr=?').bind(d[1]),
          env.DB.prepare('DELETE FROM addresses WHERE addr=?').bind(d[1])
        ]);
        return json({ ok: true });
      }

      // ---- Tiger SMS プロキシ ----
      if (p === '/api/sms/countries') {
        return json({ countries: await tiger.countries(env) });
      }

      if (p === '/api/sms/numbers') {
        const slug = (url.searchParams.get('country') || 'usa').replace(/[^a-z-]/g, '');
        return json({ numbers: await tiger.numbers(slug, env) });
      }

      if (p === '/api/sms/live') {
        const n = (url.searchParams.get('number') || '').replace(/\D/g, '');
        const after = (url.searchParams.get('after') || '0').replace(/\D/g, '') || '0';
        if (!n) return json({ error: 'number required' }, 400);
        return json(await tiger.live(n, after, env));
      }

      return env.ASSETS.fetch(req);
    } catch (e) {
      return json({ error: String(e.message || e) }, 502);
    }
  },

  // ---- 掃除 ----
  async scheduled(_, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM mails WHERE created_at < ?').bind(Date.now() - TTL),
      env.DB.prepare('DELETE FROM addresses WHERE created_at < ?').bind(Date.now() - 864e5)
    ]);
  }
};
