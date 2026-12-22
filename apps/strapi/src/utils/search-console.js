'use strict';

// Reads how the school appears in Google search. The key file stays outside the project.
const { createSign } = require('node:crypto');
const { readFile } = require('node:fs/promises');

const SITE = process.env.GOOGLE_SEARCH_SITE || 'sc-domain:pribadidepok.sch.id';
const API = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`;
const cache = new Map();

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const day = (ago) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);

async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Google answered ${response.status}: ${body.error_description || body.error?.message || ''}`);
  return body;
}

async function accessToken() {
  const key = JSON.parse(await readFile(process.env.GOOGLE_KEY_FILE, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 })}`;
  const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url')}`;
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion });
  return (await request('https://oauth2.googleapis.com/token', { method: 'POST', body })).access_token;
}

// Google lists http, https and www as separate pages. Staff see one row for each.
function mergePages(rows) {
  const merged = new Map();
  for (const row of rows) {
    const name = row.name.replace(/^https?:\/\/(www\.)?/, 'https://');
    const sum = merged.get(name) || { name, shown: 0, clicks: 0, weighted: 0 };
    sum.shown += row.shown;
    sum.clicks += row.clicks;
    sum.weighted += row.position * row.shown;
    merged.set(name, sum);
  }
  return [...merged.values()]
    .sort((a, b) => b.clicks - a.clicks || b.shown - a.shown)
    .slice(0, 10)
    .map(({ weighted, ...row }) => ({ ...row, position: row.shown ? weighted / row.shown : 0 }));
}

async function load(days) {
  const token = await accessToken();
  // Google is about two days behind.
  const query = async (start, end, extra) => (await request(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate: day(start), endDate: day(end), ...extra }),
  })).rows || [];
  const recent = [days + 1, 2];
  const [total, before, queries, pages] = await Promise.all([
    query(...recent),
    query(days * 2 + 1, days + 2),
    query(...recent, { dimensions: ['query'], rowLimit: 1000 }),
    query(...recent, { dimensions: ['page'], rowLimit: 100 }),
  ]);
  const totals = (row) => (row ? { clicks: row.clicks, shown: row.impressions, position: row.position } : null);
  const item = (row) => ({ name: row.keys[0], shown: row.impressions, clicks: row.clicks, position: row.position });
  return {
    totals: totals(total[0]),
    previous: totals(before[0]),
    queries: queries.sort((a, b) => b.impressions - a.impressions).slice(0, 15).map(item),
    pages: mergePages(pages.map(item)),
  };
}

module.exports = async function searchReport(days) {
  if (!process.env.GOOGLE_KEY_FILE) return { connected: false };
  const saved = cache.get(days);
  if (saved && Date.now() - saved.at < 3_600_000) return saved.data;
  const data = { connected: true, ...(await load(days)) };
  cache.set(days, { at: Date.now(), data });
  return data;
};
