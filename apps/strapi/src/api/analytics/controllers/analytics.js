'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const searchReport = require('../../../utils/search-console');

const TABLE = 'school_page_views';
const EVENTS = 'school_page_events';
const ACTIONS = ['WhatsApp', 'Phone call', 'Email', 'Map', 'Online form', 'Admission button', 'Social media', 'Document'];
// Actions that mean a family got in touch.
const CONTACT = ['WhatsApp', 'Phone call', 'Email', 'Online form'];
const DAYS = [7, 28, 90];
const KEEP_DAYS = 400;
let cleanedOn = '';

// Days follow the school's time zone.
const jakarta = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
const isoDay = (ago = 0) => jakarta.format(new Date(Date.now() - ago * 86_400_000));
const digest = (value) => createHash('sha256').update(String(value || '')).digest();
const text = (value, length) => String(value || '').slice(0, length);
const number = (value) => Number(value || 0);
const now = () => Math.floor(Date.now() / 1000);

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
  const rows = (start, end, table = TABLE) => db(table).whereBetween('day', [start, end]);
  const views = () => rows(from, today);
  const events = () => rows(from, today, EVENTS);
  const people = () => db.raw('count(distinct day, visitor) as visitors');
  const counted = (row) => number(row?.visitors);
  // Visitors for each value of a column, biggest first. Visits from before a column existed are left out.
  const group = async (column, limit = 8) => (await views().whereNotNull(column).whereNot(column, '')
    .select(column, people()).groupBy(column).orderBy('visitors', 'desc').limit(limit))
    .map((row) => [row[column], number(row.visitors)]);

  const [perDay, pages, entries, hours, sources, campaigns, cities, countries, devices, browsers, systems, languages, actions, actionSources, admission, contacted, stay, first] = await Promise.all([
    views().select('day').count({ views: '*' }).countDistinct({ visitors: 'visitor' }).groupBy('day'),
    views().select('path').count({ views: '*' }).avg({ seconds: 'seconds' }).groupBy('path').orderBy('views', 'desc').limit(10),
    views().whereNot('source', 'internal').select('path').count({ views: '*' }).groupBy('path').orderBy('views', 'desc').limit(8),
    // Hour of the day in Jakarta, which is seven hours ahead of the stored time.
    views().select(db.raw('floor(mod(seen + 25200, 86400) / 3600) as hour')).count({ views: '*' }).groupBy('hour'),
    views().whereNot('source', 'internal').select('source', people()).groupBy('source').orderBy('visitors', 'desc').limit(10),
    group('campaign'), group('city', 10), group('country'), group('device'), group('browser'), group('system'), group('language'),
    events().select('kind', people()).count({ taps: '*' }).groupBy('kind').orderBy('visitors', 'desc'),
    events().whereIn('kind', CONTACT).select('source', people()).groupBy('source').orderBy('visitors', 'desc').limit(8),
    views().where('path', 'like', '/daftar%').select(people()).first(),
    events().whereIn('kind', CONTACT).select(people()).first(),
    views().avg({ seconds: 'seconds' }).first(),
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

  const byHour = new Map(hours.map((row) => [number(row.hour), number(row.views)]));
  return {
    since: first?.day || null,
    totals: { ...totals, seconds: Math.round(number(stay?.seconds)) },
    previous,
    daily,
    hours: Array.from({ length: 24 }, (_unused, hour) => byHour.get(hour) || 0),
    pages: pages.map((row) => [row.path, number(row.views), row.seconds === null ? null : Math.round(Number(row.seconds))]),
    entries: entries.map((row) => [row.path, number(row.views)]),
    sources: sources.map((row) => [row.source, number(row.visitors)]),
    campaigns, cities, countries, devices, browsers, systems, languages,
    actions: actions.map((row) => [row.kind, number(row.visitors), number(row.taps)]),
    actionSources: actionSources.map((row) => [row.source || 'Direct', number(row.visitors)]),
    funnel: { visitors: totals.visitors, admission: counted(admission), contacted: counted(contacted) },
  };
}

// Who is on the website at this moment, from the last half hour of visits.
async function buildLive() {
  const db = strapi.db.connection;
  const at = now();
  const [rows, events] = await Promise.all([
    db(TABLE).where('seen', '>', at - 1800).orWhere('last_seen', '>', at - 60).orderBy('seen', 'asc').limit(5000),
    db(EVENTS).where('seen', '>', at - 1800).orderBy('seen', 'desc').limit(8),
  ]);
  const visits = new Map();
  const perMinute = new Array(30).fill(0);
  for (const row of rows) {
    const ago = Math.floor((at - number(row.seen)) / 60);
    if (ago >= 0 && ago < 30) perMinute[29 - ago] += 1;
    const visit = visits.get(row.visitor) || { start: number(row.seen), pages: 0, from: '', active: 0 };
    visit.pages += 1;
    if (row.source !== 'internal' && !visit.from) visit.from = row.source;
    visit.active = Math.max(visit.active, number(row.last_seen), number(row.seen));
    visit.latest = row;
    visits.set(row.visitor, visit);
  }
  const here = [...visits.values()].filter((visit) => visit.active > at - 60).sort((a, b) => b.active - a.active);
  return {
    now: here.length,
    perMinute,
    people: here.slice(0, 25).map(({ latest, pages, from, start }) => ({
      path: latest.path, from: from || 'Direct', city: latest.city || '', country: latest.country || '',
      device: latest.device || '', browser: latest.browser || '', pages, seconds: Math.max(0, at - start),
    })),
    taps: events.map((row) => ({ kind: row.kind, path: row.path, ago: Math.max(0, at - number(row.seen)) })),
  };
}

async function record(body) {
  const { type = 'view', path, visitor, view, kind, seconds } = body;
  const db = strapi.db.connection;
  const who = text(visitor, 24);
  if (type === 'ping') {
    const stayed = Math.min(1800, Math.max(0, Math.round(number(seconds))));
    await db(TABLE).where({ view_id: text(view, 16), visitor: who }).where('seen', '>', now() - 86_400)
      .update({ last_seen: now(), seconds: db.raw('greatest(coalesce(seconds, 0), ?)', [stayed]) });
    return true;
  }
  if (typeof path !== 'string' || !path.startsWith('/')) return false;
  const base = { day: isoDay(0), seen: now(), path: text(path, 200), visitor: who };
  if (type === 'click') {
    if (!ACTIONS.includes(kind)) return false;
    const arrived = await db(TABLE).where({ day: base.day, visitor: who }).whereNot('source', 'internal').orderBy('seen').first('source');
    await strapi.db.query('api::page-event.page-event').create({ data: { ...base, kind, source: arrived?.source || 'Direct' } });
    return true;
  }
  await strapi.db.query('api::page-view.page-view').create({
    data: {
      ...base,
      viewId: text(view, 16),
      lastSeen: base.seen,
      source: text(body.source, 60) || 'Direct',
      campaign: text(body.campaign, 40),
      device: text(body.device, 10),
      browser: text(body.browser, 30),
      system: text(body.system, 30),
      language: text(body.language, 20),
      city: text(body.city, 60),
      country: text(body.country, 60),
    },
  });
  return true;
}

module.exports = {
  async hit(ctx) {
    if (!fromWebsite(ctx)) return ctx.notFound();
    const body = ctx.request.body || {};
    if (!body.visitor || !(await record(body))) return ctx.badRequest();
    ctx.status = 204;
    return undefined;
  },

  async report(ctx) {
    if (!(await staff(ctx))) return ctx.unauthorized();
    const days = DAYS.includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 28;
    if (cleanedOn !== isoDay(0)) {
      cleanedOn = isoDay(0);
      for (const table of [TABLE, EVENTS]) await strapi.db.connection(table).where('day', '<', isoDay(KEEP_DAYS)).del();
    }
    ctx.set('Cache-Control', 'no-store');
    ctx.body = await build(days);
    return undefined;
  },

  async live(ctx) {
    if (!(await staff(ctx))) return ctx.unauthorized();
    ctx.set('Cache-Control', 'no-store');
    ctx.body = await buildLive();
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
