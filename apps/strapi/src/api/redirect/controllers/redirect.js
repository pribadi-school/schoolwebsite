'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');

const digest = (value) => createHash('sha256').update(String(value || '')).digest();

function allowed(ctx) {
  const key = process.env.WEBSITE_SYNC_KEY;
  // Without a key the list is open only during local development.
  if (!key) return /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(process.env.PUBLIC_URL || 'http://127.0.0.1');
  return timingSafeEqual(digest(ctx.request.get('x-website-key')), digest(key));
}

module.exports = {
  async rules(ctx) {
    if (!allowed(ctx)) return ctx.notFound();
    const data = await strapi.db.query('api::redirect.redirect').findMany({
      where: { enabled: true },
      select: ['source', 'target', 'code'],
    });
    ctx.body = { data: data.map(({ source, target, code }) => ({ source, target, code })) };
  },
};
