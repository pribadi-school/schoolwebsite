'use strict';

const assert = require('node:assert/strict');
const { load } = require('cheerio');
const { routes, legacyMedia } = require('./content/routes.json');
const seed = require('./content/seed.json');

const base = new URL(process.env.TEST_WEBSITE_URL || 'http://127.0.0.1:3000');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
  throw new Error('The smoke check only connects to the local replacement.');
}

async function get(uri, status = 200, options = {}) {
  const target = new URL(uri, base);
  assert.equal(target.origin, base.origin);
  const response = await fetch(target, { ...options, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, status, `Unexpected status for ${uri}`);
  return response;
}

async function verify() {
  const health = await (await get('/healthz')).json();
  assert.equal(health.status, 'ok');
  const homepage = load(await (await get('/')).text());
  assert.ok(homepage('#homepage-custom').length);
  assert.ok(homepage('[data-hp-hotnews] .hp-hotnews-slide').length);
  assert.ok(homepage('script[src*="alumni-map.js"]').length);
  assert.ok(homepage('#site-header a[href^="/daftar"]').length);
  const idHome = load(await (await get('/', 200, { headers: { Cookie: 'hp_lang=id' } })).text());
  assert.equal(idHome('html').attr('lang'), 'id');
  assert.notEqual(idHome('.hp-hotnews-title').first().text(), homepage('.hp-hotnews-title').first().text());

  const destinations = Object.keys(routes);
  const rendered = new Map();
  for (let offset = 0; offset < destinations.length; offset += 8) {
    await Promise.all(destinations.slice(offset, offset + 8).map(async (route) => {
      const res = await get(route);
      const body = await res.text();
      assert.match(body, /<title>[\s\S]+?<\/title>/i, route);
      assert.ok(!body.includes('sekolahpribadi.local'), route);
      rendered.set(route, load(body));
    }));
  }
  const admission = rendered.get('/daftar/');
  assert.equal(admission('.elementor-accordion-item').length, seed.faqs.length);
  assert.ok(admission(`a[href="${seed.admission.registrationUrl}"]`).length);
  assert.equal(admission('[data-calendly]').attr('href'), seed.admission.scheduleUrl);
  assert.equal(admission('#btn-whatsapp').attr('href'), seed.admission.whatsAppUrl);
  // The article list page was retired: its old addresses go to the homepage.
  for (const retired of ['/articles/', '/articles/2/', '/articles/page/2/', '/blog/']) {
    assert.equal((await get(retired, 301)).headers.get('location'), '/');
  }
  const search = load(await (await get('/?s=Changing%20Point')).text());
  assert.ok(search('a[href="/post/changing-point/"]').length);
  const article = rendered.get('/post/changing-point/');
  assert.match(article('.single-post-title').text(), /Changing Point/);
  assert.equal(new Date(article('time.meta-date').attr('datetime')).valueOf(), new Date(seed.articles.find((entry) => entry.slug === 'changing-point').originalDate).valueOf());
  const alias = Object.keys(legacyMedia)[0];
  assert.equal((await get(alias, 301)).headers.get('location'), legacyMedia[alias]);
  await get(legacyMedia[alias], 200, { method: 'HEAD' });
  const hero = homepage('#homepage-custom video source').attr('src');
  if (hero) {
    const result = await get(hero, 206, { headers: { Range: 'bytes=0-255' } });
    assert.equal((await result.arrayBuffer()).byteLength, 256);
  }
  assert.equal((await get('/programs/guidance/', 301)).headers.get('location'), '/programs/career_planning/');
  await get('/wp-json/', 410);
  await get('/this-does-not-exist/', 404);
  console.log(`Verified ${destinations.length} routes against ${health.content} data, plus pagination, redirect, media, and admissions links.`);
}
verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
