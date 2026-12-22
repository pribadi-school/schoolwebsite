'use strict';

// Our own visitor counter. A small script on each page reports the visit; it is passed to Strapi, which keeps it.
// No cookies are set and no IP address is stored: "visitor" is a code made from the IP address and browser,
// which changes every day, so the same person cannot be followed from one day to the next.
const { createHmac, randomBytes } = require('node:crypto');

const BOTS = /bot|crawl|spider|slurp|preview|headless|facebookexternalhit|curl|wget|python|lighthouse|monitor|uptime/i;
const NAMES = [
  [/(^|\.)google\./, 'Google search'], [/(^|\.)(bing|yahoo|duckduckgo|yandex|ecosia)\./, 'Other search engines'],
  [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'], [/^(t\.co|x\.com|twitter\.com)$/, 'X (Twitter)'], [/(^|\.)linkedin\.com$/, 'LinkedIn'],
];

const script = `<script>(function(){if(navigator.webdriver||window.self!==window.top||!navigator.sendBeacon)return;var u=new URLSearchParams(location.search);navigator.sendBeacon('/_hit',JSON.stringify({p:location.pathname,r:document.referrer,u:u.get('utm_source')||(u.has('fbclid')?'facebook':'')}))})();</script>`;

const clean = (host) => host.toLowerCase().replace(/^www\./, '');

function source(referrer, campaign, ownHosts) {
  if (campaign) return String(campaign).replace(/[^\w .-]/g, '').slice(0, 40) || 'Direct';
  let host;
  try {
    host = clean(new URL(referrer).hostname);
  } catch {
    return 'Direct';
  }
  if (ownHosts.includes(host)) return 'internal';
  return (NAMES.find(([pattern]) => pattern.test(host)) || [null, host.slice(0, 60)])[1];
}

function createVisits({ url, key, siteHost }) {
  if (!url) return { script: '', handler: (_req, res) => res.status(204).end() };
  const endpoint = new URL('api/analytics-hit', `${url.replace(/\/$/, '')}/`);
  const secret = key || randomBytes(32).toString('hex');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
  const recent = new Map();
  setInterval(() => recent.clear(), 60_000).unref();

  function handler(req, res) {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2000) req.destroy();
    });
    req.on('end', () => {
      res.status(204).end();
      try {
        const agent = String(req.headers['user-agent'] || '');
        if (!agent || BOTS.test(agent)) return;
        const hit = JSON.parse(body);
        const path = typeof hit.p === 'string' && /^\/[^?#\s]{0,200}$/.test(hit.p) ? hit.p : '';
        if (!path) return;
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
        const visitor = createHmac('sha256', secret).update(`${day.format(new Date())}|${ip}|${agent}`).digest('hex').slice(0, 24);
        // A real person does not open more than this in a minute.
        const seen = (recent.get(visitor) || 0) + 1;
        recent.set(visitor, seen);
        if (seen > 40) return;
        const device = /iPad|Tablet/i.test(agent) ? 'Tablet' : /Mobi|Android|iPhone/i.test(agent) ? 'Phone' : 'Computer';
        const own = [clean(siteHost), clean(String(req.headers.host || '').split(':')[0])];
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Website-Key': key } : {}) },
          body: JSON.stringify({ path, visitor, device, source: source(hit.r, hit.u, own) }),
          signal: AbortSignal.timeout(4000),
          redirect: 'error',
        }).then((response) => {
          if (!response.ok) console.error(`Could not record a visit: HTTP ${response.status}`);
        }, (error) => console.error('Could not record a visit:', error.message));
      } catch {
        // A malformed report is not worth logging.
      }
    });
  }

  return { script, handler };
}

module.exports = { createVisits, source };
