'use strict';

const { createHash } = require('node:crypto');
const { stat } = require('node:fs/promises');
const path = require('node:path');
const mime = require('mime-types');
const mysql = require('mysql2/promise');

const strapiRoot = path.resolve(__dirname, '..');
try {
  process.loadEnvFile(path.join(strapiRoot, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const { createStrapi } = require('@strapi/strapi');
const siteRoot = path.resolve(strapiRoot, '../website');
const publicRoot = path.join(siteRoot, 'public');
const seed = require(path.join(siteRoot, 'content', 'seed.json'));
const counts = { documentsCreated: 0, documentsSkipped: 0, filesUploaded: 0, filesReused: 0 };

function models(app) {
  return Object.fromEntries(['article', 'admission', 'admission-faq', 'homepage-highlight', 'site-media'].map((name) => [name, app.documents(`api::${name}.${name}`)]));
}

async function createOnce(service, key, dataFactory) {
  const filter = key ? { filters: key } : {};
  const existing = await service.findFirst({ ...filter, status: 'draft' });
  if (existing) {
    counts.documentsSkipped += 1;
    return existing;
  }
  const data = await dataFactory();
  const document = await service.create({ data, status: 'published' });
  counts.documentsCreated += 1;
  return document;
}

function mediaUploader(app) {
  const files = app.db.query('plugin::upload.file');
  const upload = app.plugin('upload').service('upload');
  const pending = new Map();
  return (uri, label) => {
    if (!uri) return Promise.resolve(null);
    if (!/^\/assets\/media\/[A-Za-z0-9._-]+$/.test(uri)) throw new Error(`Invalid archived media path: ${uri}`);
    if (!pending.has(uri)) {
      const doUpload = async () => {
        const tag = `School archive: ${createHash('sha256').update(uri).digest('hex')}`;
        const existing = await files.findOne({ where: { caption: tag } });
        if (existing) {
          counts.filesReused += 1;
          return existing;
        }
        const filepath = path.join(publicRoot, uri.slice(1));
        const meta = await stat(filepath);
        const filename = path.basename(filepath).replace(/^[a-f0-9]{12}-/, '');
        const [file] = await upload.upload({
          data: { fileInfo: { name: label || filename, caption: tag } },
          files: {
            filepath,
            originalFilename: filename,
            mimetype: mime.lookup(filename) || 'application/octet-stream',
            size: meta.size,
          },
        });
        counts.filesUploaded += 1;
        return file;
      };
      pending.set(uri, doUpload());
    }
    return pending.get(uri);
  };
}

async function importContent(app) {
  const content = models(app);
  const upload = mediaUploader(app);
  const originalByVariant = new Map(seed.media.flatMap((media) => media.legacyUrls.map((uri) => [uri, media.asset])));
  let complete = 0;
  for (const { key, label, asset, legacyUrls } of seed.media) {
    await createOnce(content['site-media'], { key }, async () => {
      const file = await upload(asset, label);
      return { key, label, legacyUrls, file: file.id, baselineHash: file.hash };
    });
    complete += 1;
    if (complete % 100 === 0) console.log(`Processed ${complete} of ${seed.media.length} archived media groups.`);
  }
  for (const { featureImage, ...article } of seed.articles) {
    await createOnce(content.article, { slug: article.slug }, async () => {
      const file = await upload(originalByVariant.get(featureImage) || featureImage);
      return { ...article, featureImage: file?.id ?? null };
    });
  }
  await createOnce(content.admission, null, async () => seed.admission);
  for (const faq of seed.faqs) await createOnce(content['admission-faq'], { key: faq.key }, async () => faq);
  for (const { image, ...highlight } of seed.highlights) {
    await createOnce(content['homepage-highlight'], { key: highlight.key }, async () => {
      const file = await upload(originalByVariant.get(image) || image);
      return { ...highlight, image: file?.id ?? null };
    });
  }
}

async function main() {
  process.chdir(strapiRoot);
  const app = createStrapi({ appDir: strapiRoot, distDir: strapiRoot });
  let lock;
  try {
    const connection = app.config.get('database.connection.connection');
    lock = await mysql.createConnection(connection);
    const name = `school-import-${createHash('sha256').update(connection.database).digest('hex').slice(0, 32)}`;
    const [[{ acquired }]] = await lock.execute('SELECT GET_LOCK(?, 0) AS acquired', [name]);
    if (acquired !== 1) throw new Error('Another archive import is running for this database.');
    await app.load();
    await importContent(app);
    console.log(JSON.stringify(counts));
  } finally {
    try { await app.destroy(); }
    finally { await lock?.end(); }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
