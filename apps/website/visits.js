'use strict';

// Our own visitor counter. A small script on each page reports the visit; it is passed to Strapi, which keeps it.
// No cookies are set and no IP address is stored: "visitor" is a code made from the IP address and browser,
// which changes every day, so the same person cannot be followed from one day to the next. The town is looked
// up here, on our own server, and only its name is kept.
const { createHmac, randomBytes } = require('node:crypto');
const { createPlaces } = require('./places');

const BOTS = /bot|crawl|spider|slurp|preview|headless|facebookexternalhit|curl|wget|python|lighthouse|monitor|uptime/i;
const NAMES = [
  [/(^|\.)google\./, 'Google search'], [/(^|\.)(bing|yahoo|duckduckgo|yandex|ecosia)\./, 'Other search engines'],
  [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'], [/^(t\.co|x\.com|twitter\.com)$/, 'X (Twitter)'], [/(^|\.)linkedin\.com$/, 'LinkedIn'],
];
// Apps that open links inside themselves often send no referrer, but name themselves.
const APPS = [[/Instagram/, 'Instagram'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/WhatsApp/, 'WhatsApp'], [/musical_ly|TikTok/i, 'TikTok']];
const BROWSERS = [
  [/Instagram/, 'Instagram app'], [/FBAN|FBAV|FB_IAB/, 'Facebook app'], [/EdgA?\/|EdgiOS/, 'Edge'], [/SamsungBrowser/, 'Samsung Internet'],
  [/OPR\/|Opera/, 'Opera'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
];
const SYSTEMS = [[/Android/, 'Android'], [/iPhone|iPad|iPod/, 'iPhone or iPad'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/CrOS/, 'Chromebook'], [/Linux/, 'Linux']];
// The taps worth knowing about. The page script names them, and Strapi accepts only these.
const ACTIONS = ['WhatsApp', 'Phone call', 'Email', 'Map', 'Online form', 'Admission button', 'Social media', 'Document'];

// Runs in the visitor's browser. It is sent as text, so it must not use anything outside itself.
function report() {
  if (navigator.webdriver || window.self !== window.top || !navigator.sendBeacon || !window.crypto) return;
  var query = new URLSearchParams(location.search);
  var id = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), function (byte) { return (byte % 36).toString(36); }).join('');
  var seconds = 0;
  function send(data) { data.v = id; navigator.sendBeacon('/_hit', JSON.stringify(data)); }
  send({ p: location.pathname, r: document.referrer, u: query.get('utm_source') || (query.has('fbclid') ? 'facebook' : ''), c: query.get('utm_campaign') || '' });
  // Count only the time the page is really on screen, for at most half an hour.
  setInterval(function () {
    if (document.visibilityState !== 'visible' || seconds >= 1800) return;
    seconds += 1;
    if (seconds % 20 === 0) send({ a: 'ping', s: seconds });
  }, 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send({ a: 'ping', s: seconds }); });
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    var to;
    try { to = new URL(link.href); } catch (error) { return; }
    var host = to.hostname.replace(/^www\./, '');
    var kind = to.protocol === 'tel:' ? 'Phone call'
      : to.protocol === 'mailto:' ? 'Email'
      : /^(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)$/.test(host) ? 'WhatsApp'
      : /^(maps\.app\.goo\.gl|maps\.google\.[a-z.]+)$/.test(host) || (/^(goo\.gl|google\.[a-z.]+)$/.test(host) && to.pathname.indexOf('/maps') === 0) ? 'Map'
      : host === 'forms.gle' || (host === 'docs.google.com' && to.pathname.indexOf('/forms') === 0) ? 'Online form'
      : host === location.hostname.replace(/^www\./, '') && /^\/daftar\/?$/.test(to.pathname) ? 'Admission button'
      : /(^|\.)(instagram\.com|facebook\.com|youtube\.com|youtu\.be|tiktok\.com)$/.test(host) ? 'Social media'
      : host === 'drive.google.com' || /\.(pdf|docx?|xlsx?)$/i.test(to.pathname) ? 'Document'
      : '';
    if (kind) send({ a: 'click', k: kind, p: location.pathname });
  }, true);
}

const script = `<script>(${report})();</script>`;

const clean = (host) => host.toLowerCase().replace(/^www\./, '');
const plain = (value, length) => String(value || '').replace(/[^\w .-]/g, '').slice(0, length);
const match = (list, agent, other) => (list.find(([pattern]) => pattern.test(agent)) || [null, other])[1];
const validPath = (value) => (typeof value === 'string' && /^\/[^?#\s]{0,200}$/.test(value) ? value : '');

function source(referrer, campaign, ownHosts) {
  if (campaign) return plain(campaign, 40) || 'Direct';
  let host;
  try {
    host = clean(new URL(referrer).hostname);
  } catch {
    return 'Direct';
  }
  if (ownHosts.includes(host)) return 'internal';
  return match(NAMES, host, host.slice(0, 60));
}

function createVisits({ url, key, siteHost, geoFile }) {
  if (!url) return { script: '', handler: (_req, res) => res.status(204).end() };
  const endpoint = new URL('api/analytics-hit', `${url.replace(/\/$/, '')}/`);
  const secret = key || randomBytes(32).toString('hex');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
  const place = createPlaces(geoFile);
  const reports = new Map();
  const views = new Map();
  setInterval(() => { reports.clear(); views.clear(); }, 60_000).unref();

  // A real person does not do more than this in a minute.
  const over = (counter, visitor, limit) => {
    const count = (counter.get(visitor) || 0) + 1;
    counter.set(visitor, count);
    return count > limit;
  };

  function forward(data) {
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Website-Key': key } : {}) },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
    }).then((response) => {
      if (!response.ok) console.error(`Could not record a visit: HTTP ${response.status}`);
    }, (error) => console.error('Could not record a visit:', error.message));
  }

  async function record(req, body) {
    const agent = String(req.headers['user-agent'] || '');
    if (!agent || BOTS.test(agent)) return;
    const hit = JSON.parse(body);
    const view = typeof hit.v === 'string' && /^[a-z0-9]{16}$/.test(hit.v) ? hit.v : '';
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
    const visitor = createHmac('sha256', secret).update(`${day.format(new Date())}|${ip}|${agent}`).digest('hex').slice(0, 24);
    if (over(reports, visitor, 120)) return;

    if (hit.a === 'ping') {
      const seconds = Math.round(Number(hit.s));
      if (view && seconds >= 0) forward({ type: 'ping', visitor, view, seconds: Math.min(seconds, 1800) });
      return;
    }
    const path = validPath(hit.p);
    if (!path) return;
    if (hit.a === 'click') {
      if (ACTIONS.includes(hit.k)) forward({ type: 'click', visitor, kind: hit.k, path });
      return;
    }
    if (over(views, visitor, 40)) return;
    const own = [clean(siteHost), clean(String(req.headers.host || '').split(':')[0])];
    let from = source(hit.r, hit.u, own);
    if (from === 'Direct') from = match(APPS, agent, 'Direct');
    forward({
      type: 'view',
      visitor,
      view,
      path,
      source: from,
      campaign: plain(hit.c, 40),
      device: /iPad|Tablet/i.test(agent) ? 'Tablet' : /Mobi|Android|iPhone/i.test(agent) ? 'Phone' : 'Computer',
      browser: match(BROWSERS, agent, 'Other'),
      system: match(SYSTEMS, agent, 'Other'),
      language: /(?:^|;\s*)hp_lang=id(?:;|$)/.test(req.headers.cookie || '') ? 'Indonesian' : 'English',
      ...(await place(ip)),
    });
  }

  function handler(req, res) {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2000) req.destroy();
    });
    req.on('end', () => {
      res.status(204).end();
      // A malformed report is not worth logging.
      record(req, body).catch(() => {});
    });
  }

  return { script, handler };
}

module.exports = { createVisits, source };
