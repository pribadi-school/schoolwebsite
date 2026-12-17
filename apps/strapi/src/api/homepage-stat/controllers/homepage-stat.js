'use strict';

module.exports = {
  async numbers(ctx) {
    const row = await strapi.db.query('api::homepage-stat.homepage-stat').findOne();
    ctx.body = { data: row ? { international: row.international, national: row.national, regional: row.regional } : null };
  },
};
