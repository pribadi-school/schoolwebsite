'use strict';
// Imports a JSON export from the WordPress Redirection plugin. Existing source URLs are skipped.
// Usage: node scripts/import-redirects.js /path/to/redirects.json
const path = require('node:path');
const { readFileSync } = require('node:fs');

const file = process.argv[2];
if (!file) throw new Error('Pass the path to the Redirection JSON export.');
const { redirects } = JSON.parse(readFileSync(path.resolve(file), 'utf8'));
const root = path.resolve(__dirname, '..');
process.chdir(root);
try { process.loadEnvFile(path.join(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const { createStrapi } = require('@strapi/strapi');

const trim = (value) => value.replace(/\/+(?=\?|$)/, '') || '/';
const key = (value) => trim(value).toLowerCase();

// The plugin allows the same source more than once. Keep the enabled copy.
const rules = new Map();
let unsupported = 0;
for (const item of redirects) {
  if (item.regex || item.action_type !== 'url' || item.match_type !== 'url') {
    console.log(`unsupported rule type, skipped: ${item.url}`);
    unsupported += 1;
    continue;
  }
  const current = rules.get(key(item.url));
  if (!current || (!current.enabled && item.enabled)) rules.set(key(item.url), item);
}

(async () => {
  const app = createStrapi({ appDir: root, distDir: root });
  let created = 0, existing = 0, failed = 0;
  try {
    await app.load();
    const uid = 'api::redirect.redirect';
    const known = new Set((await app.db.query(uid).findMany({ select: ['source'] })).map((row) => key(row.source)));
    for (const [id, item] of rules) {
      if (known.has(id)) { existing += 1; continue; }
      let target = String(item.action_data?.url || '').trim();
      if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(target)) target = `https://${target}`;
      try {
        await app.documents(uid).create({ data: { source: item.url, target, code: item.action_code, enabled: !!item.enabled } });
        created += 1;
      } catch (error) {
        failed += 1;
        console.log(`failed: ${item.url} -> ${target}: ${error.message}`);
      }
    }
  } finally {
    console.log({ inFile: redirects.length, duplicates: redirects.length - rules.size - unsupported, unsupported, created, existing, failed });
    await app.destroy();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
