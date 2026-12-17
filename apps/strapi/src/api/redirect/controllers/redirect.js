'use strict';

module.exports = {
  async rules(ctx) {
    const data = await strapi.db.query('api::redirect.redirect').findMany({
      where: { enabled: true },
      select: ['source', 'target', 'code'],
    });
    ctx.body = { data: data.map(({ source, target, code }) => ({ source, target, code })) };
  },
};
