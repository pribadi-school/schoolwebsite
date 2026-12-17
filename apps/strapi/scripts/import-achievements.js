'use strict';
// Copies the achievement tiles from the archived homepage into Strapi. Does nothing if tiles already exist.
const path = require('node:path');
const { copyFileSync, mkdirSync, readFileSync } = require('node:fs');

const root = path.resolve(__dirname, '..');
const site = path.resolve(root, '../website');
process.chdir(root);
try { process.loadEnvFile(path.join(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const { load } = require(path.join(site, 'node_modules', 'cheerio'));
const { createStrapi } = require('@strapi/strapi');

// The dashboard can only show photos it serves itself, so copy them into its uploads folder.
const uploaded = (uri) => {
  if (!uri.startsWith('/assets/')) return uri;
  const name = `achievement-${path.basename(uri)}`;
  mkdirSync(path.join(root, 'public/uploads'), { recursive: true });
  copyFileSync(path.join(site, 'public', uri), path.join(root, 'public/uploads', name));
  return `/uploads/${name}`;
};

const tiles = (file) => {
  const $ = load(readFileSync(path.join(site, 'content/pages', file), 'utf8'));
  return $('.hp-achieve-track').first().children('.hp-achieve-tile').toArray().map((element) => {
    const tile = $(element);
    return {
      name: tile.find('.hp-achieve-tile-name').text().trim(),
      title: tile.find('.hp-achieve-tile-title').text().trim(),
      image: tile.find('img').attr('src'),
      linkUrl: tile.attr('href') || '',
    };
  });
};

(async () => {
  const app = createStrapi({ appDir: root, distDir: root });
  try {
    await app.load();
    const uid = 'api::homepage-achievement.homepage-achievement';
    if (await app.db.query(uid).count()) { console.log('Achievements already imported.'); return; }
    const indonesian = tiles('home.id.html');
    const seen = new Set();
    let position = 0;
    for (const tile of tiles('home.html')) {
      if (seen.has(tile.image)) continue;
      seen.add(tile.image);
      const id = indonesian.find((other) => other.image === tile.image);
      await app.documents(uid).create({ data: {
        position: position++, name: tile.name, titleEn: tile.title, titleId: id?.title || tile.title, image: uploaded(tile.image), linkUrl: tile.linkUrl,
      } });
    }
    console.log(`Imported ${position} achievements.`);
  } finally {
    await app.destroy();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
