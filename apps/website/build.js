'use strict';

const { readFileSync, existsSync, readdirSync, statSync } = require('node:fs');
const path = require('node:path');
const routes = require('./content/routes.json');
const seed = require('./content/seed.json');
const root = path.join(__dirname, 'public');
const errors = [];
const files = new Set();

function localFile(uri) {
  if (typeof uri !== 'string' || !uri.startsWith('/assets/')) return;
  const file = path.join(root, uri.split(/[?#]/, 1)[0]);
  if (files.has(file)) return;
  files.add(file);
  if (!existsSync(file)) errors.push(`Missing ${uri}`);
}

for (const [route, entry] of Object.entries(routes.routes)) {
  for (const name of [entry.template, entry.idTemplate].filter(Boolean)) {
    const file = path.join(__dirname, 'content/pages', name);
    if (!existsSync(file)) errors.push(`Missing template for ${route}: ${name}`);
    else {
      const html = readFileSync(file, 'utf8');
      for (const match of html.matchAll(/(?<![\w./])\/assets\/[^\s,"'<>;)#?]+/g)) localFile(match[0]);
      if (html.includes('sekolahpribadi.local')) errors.push(`Archive hostname leaked into ${name}`);
    }
  }
}
for (const uri of Object.values(routes.legacyMedia)) localFile(uri);
for (const entry of seed.media) localFile(entry.asset);
for (const name of readdirSync(root, { recursive: true })) {
  const file = path.join(root, name);
  if (statSync(file).isFile() && /\.(?:php|sql|zip)$/i.test(name)) errors.push(`Unexpected runtime file ${name}`);
  if (!name.endsWith('.css')) continue;
  for (const match of readFileSync(file, 'utf8').matchAll(/url\(["']?(\/assets\/[^\s,"'<>;)#?]+)/g)) localFile(match[1]);
}
for (const slug of seed.articles.map((entry) => entry.slug)) {
  if (!Object.hasOwn(routes.routes, `/post/${slug}/`)) errors.push(`Article missing route: ${slug}`);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Built and validated ${Object.keys(routes.routes).length} routes and ${files.size} referenced files.`);
}
