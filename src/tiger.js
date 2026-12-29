const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function get(url, env) {
  const headers = { 'user-agent': UA, 'accept-language': 'en-US,en' };
  if (env.TIGER_COOKIE) headers.cookie = env.TIGER_COOKIE;
  const r = await fetch(url, { headers, cf: { cacheTtl: 45, cacheEverything: true } });
  if (!r.ok) throw new Error('upstream ' + r.status);
  return r;
}

const strip = s => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// /free の国カード一覧
export async function countries(env) {
  const html = await (await get('https://tiger-sms.com/free', env)).text();
  const out = [];
  const re = /<a[^>]+href="(?:https?:\/\/tiger-sms\.com)?\/free\/([a-z][a-z-]*)"[^>]*>([\s\S]{0,400}?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    const txt = strip(m[2]);
    if (txt.startsWith('+')) continue;            // 番号リンクは除外
    const num = txt.match(/Numbers:\s*(\d+)/);
    const live = txt.match(/Active:\s*(\d+)/);
    const name = txt.replace(/Numbers:.*$/, '').trim();
    if (!name) continue;
    out.push({ slug: m[1], name, numbers: num ? +num[1] : 0, active: live ? +live[1] : 0 });
  }
  return out.sort((a, b) => b.active - a.active);
}

// 国ページの番号一覧
export async function numbers(slug, env) {
  const html = await (await get(`https://tiger-sms.com/free/${slug}`, env)).text();
  const out = [];
  const re = new RegExp(
    `<a[^>]+href="(?:https?:\\/\\/tiger-sms\\.com)?\\/free\\/${slug}\\/(\\d+)"[^>]*>([\\s\\S]{0,300}?)<\\/a>`,
    'g'
  );
  for (const m of html.matchAll(re)) {
    const txt = strip(m[2]);
    const age = txt.match(/(Last SMS[^·]{0,40}ago|\d+ (?:minute|hour|day)s? ago)/);
    out.push({
      number: m[1],
      label: '+' + m[1],
      live: /Active/.test(txt),
      age: age ? age[1] : null
    });
  }
  return out;
}

// ライブ取得（JSONを中継。Cookieがあれば全文コード）
export async function live(number, after, env) {
  const r = await get(`https://tiger-sms.com/free/live/${number}?after=${after || 0}`, env);
  const d = await r.json();
  return {
    number: d.number,
    state: d.state,
    locked: !!d.gate,
    items: (d.items || []).map(i => ({
      id: i.id,
      service: i.service,
      code: i.code || null,
      mask: i.code_mask || null,
      body: i.body,
      at: i.received_at
    })),
    cursor: d.cursor,
    total: d.total,
    poll: d.poll_interval || 15
  };
}
