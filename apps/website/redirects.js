'use strict';

const key = (value) => value.toLowerCase().replace(/\/+(?=\?|$)/, '') || '/';
const decode = (value) => { try { return decodeURI(value); } catch { return value; } };

function createRedirects({ url, ttl = 15_000 }) {
  if (!url) return (_req, _res, next) => next();
  const endpoint = new URL('api/redirect-rules', `${url.replace(/\/$/, '')}/`);
  let rules = new Map();
  let expiresAt = 0;
  let pending;

  async function refresh() {
    try {
      const headers = process.env.WEBSITE_SYNC_KEY ? { 'X-Website-Key': process.env.WEBSITE_SYNC_KEY } : {};
      const response = await fetch(endpoint, { headers, signal: AbortSignal.timeout(3000), redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { data } = await response.json();
      rules = new Map(data.map((rule) => [key(decode(rule.source)), rule]));
    } catch (error) {
      console.error('Could not refresh redirections:', error.message);
    }
    expiresAt = Date.now() + ttl;
    pending = undefined;
  }

  return async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || req.path === '/healthz') return next();
    if (Date.now() >= expiresAt) await (pending ||= refresh());
    const split = req.originalUrl.indexOf('?');
    const query = split < 0 ? '' : req.originalUrl.slice(split);
    const path = decode(split < 0 ? req.originalUrl : req.originalUrl.slice(0, split));
    const exact = query && rules.get(key(path + decode(query)));
    const rule = exact || rules.get(key(path));
    if (!rule) return next();
    const target = !exact && query && !/[?#]/.test(rule.target) ? rule.target + query : rule.target;
    res.set('Cache-Control', 'no-store');
    res.redirect(rule.code, target);
  };
}

module.exports = { createRedirects };
