'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const searchReport = require('../../../utils/search-console');

const TABLE = 'school_page_views';
const DAYS = [7, 28, 90];
const KEEP_DAYS = 400;
let cleanedOn = '';

// Days follow the school's time zone.
const jakarta = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
const isoDay = (ago = 0) => jakarta.format(new Date(Date.now() - ago * 86_400_000));
const digest = (value) => createHash('sha256').update(String(value || '')).digest();
const text = (value, length) => String(value || '').slice(0, length);

function fromWebsite(ctx) {
  const key = process.env.WEBSITE_SYNC_KEY;
  // Without a key this is open only during local development.
  if (!key) return /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(process.env.PUBLIC_URL || 'http://127.0.0.1');
  return timingSafeEqual(digest(ctx.request.get('x-website-key')), digest(key));
}

async function staff(ctx) {
  const [scheme, token] = String(ctx.request.get('authorization')).split(/\s+/);
  const manager = strapi.sessionManager;
  if (scheme?.toLowerCase() !== 'bearer' || !token || !manager) return false;
  const result = manager('admin').validateAccessToken(token);
  if (!result.isValid || !(await manager('admin').isSessionActive(result.payload.sessionId))) return false;
  const id = Number(result.payload.userId);
  const user = await strapi.db.query('admin::user').findOne({ where: { id: Number.isFinite(id) ? id : result.payload.userId } });
  return user?.isActive === true;
}

async function build(days) {
  const db = strapi.db.connection;
  const today = isoDay(0);
  const from = isoDay(days - 1);
  const rows = (start, end) => db(TABLE).whereBetween('day', [start, end]);
  const people = () => db.raw('count(distinct day, visitor) as visitors');
  const number = (value) => Number(value || 0);

  const [perDay, pages, sources, devices, live, first] = await Promise.all([
    rows(from, today).select('day').count({ views: '*' }).countDistinct({ visitors: 'visitor' }).groupBy('day'),
    rows(from, today).select('path').count({ views: '*' }).groupBy('path').orderBy('views', 'desc').limit(10),
    rows(from, today).whereNot('source', 'internal').select('source', people()).groupBy('source').orderBy('visitors', 'desc').limit(8),
    rows(from, today).select('device', people()).groupBy('device').orderBy('visitors', 'desc'),
    db(TABLE).where('seen', '>', Math.floor(Date.now() / 1000) - 1800).countDistinct({ visitors: 'visitor' }).first(),
    db(TABLE).min({ day: 'day' }).first(),
  ]);

  const byDay = new Map(perDay.map((row) => [row.day, row]));
  const daily = [];
  for (let ago = days - 1; ago >= 0; ago -= 1) {
    const day = isoDay(ago);
    daily.push({ date: day, visitors: number(byDay.get(day)?.visitors), views: number(byDay.get(day)?.views) });
  }
  const totals = daily.reduce((sum, row) => ({ visitors: sum.visitors + row.visitors, views: sum.views + row.views }), { visitors: 0, views: 0 });

  // A comparison is only fair once counting covers the whole earlier period.
  let previous = null;
  const earlier = isoDay(days * 2 - 1);
  if (first?.day && first.day <= earlier) {
    const before = await rows(earlier, isoDay(days)).select(db.raw('count(*) as views'), people()).first();
    previous = { visitors: number(before.visitors), views: number(before.views) };
  }

  return {
    since: first?.day || null,
    totals,
    previous,
    daily,
    live: number(live?.visitors),
    pages: pages.map((row) => [row.path, number(row.views)]),
    sources: sources.map((row) => [row.source, number(row.visitors)]),
    devices: devices.map((row) => [row.device, number(row.visitors)]),
  };
}

module.exports = {
  async hit(ctx) {
    if (!fromWebsite(ctx)) return ctx.notFound();
    const { path, visitor, device, source } = ctx.request.body || {};
    if (typeof path !== 'string' || !path.startsWith('/') || !visitor) return ctx.badRequest();
    await strapi.db.query('api::page-view.page-view').create({
      data: { day: isoDay(0), seen: Math.floor(Date.now() / 1000), path: text(path, 200), visitor: text(visitor, 24), device: text(device, 10), source: text(source, 60) || 'Direct' },
    });
    ctx.status = 204;
    return undefined;
  },

  async report(ctx) {
    if (!(await staff(ctx))) return ctx.unauthorized();
    const days = DAYS.includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 28;
    if (cleanedOn !== isoDay(0)) {
      cleanedOn = isoDay(0);
      await strapi.db.connection(TABLE).where('day', '<', isoDay(KEEP_DAYS)).del();
    }
    ctx.set('Cache-Control', 'no-store');
    ctx.body = await build(days);
    return undefined;
  },

  async search(ctx) {
    if (!(await staff(ctx))) return ctx.unauthorized();
    const days = DAYS.includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 28;
    ctx.set('Cache-Control', 'no-store');
    try {
      ctx.body = await searchReport(days);
    } catch (error) {
      strapi.log.error(`Search Console: ${error.message}`);
      ctx.status = 502;
      ctx.body = { error: 'Google search numbers are not available right now.' };
    }
    return undefined;
  },
};
