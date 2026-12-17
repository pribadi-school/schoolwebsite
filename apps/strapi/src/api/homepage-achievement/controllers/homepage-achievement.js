'use strict';

module.exports = {
  async tiles(ctx) {
    const rows = await strapi.db.query('api::homepage-achievement.homepage-achievement').findMany({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
    ctx.body = { data: rows.map(({ name, titleEn, titleId, image, linkUrl }) => ({ name, titleEn, titleId, image, linkUrl })) };
  },
};
