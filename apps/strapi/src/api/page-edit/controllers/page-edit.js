'use strict';

module.exports = {
  async overrides(ctx) {
    const rows = await strapi.db.query('api::page-edit.page-edit').findMany();
    ctx.body = { data: rows.map((row) => ({ path: row.path, locale: row.locale_code, edits: row.current || {} })) };
  },
};
