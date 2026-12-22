'use strict';

const { randomBytes } = require('node:crypto');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { createCms } = require('./cms');
const { createRedirects } = require('./redirects');
const { createAchievements } = require('./achievements');
const { createPageEdits } = require('./page-edits');
const { createVisits } = require('./visits');
const { articlePage, renderPage, searchPage, statusPage } = require('./render');
const { routes, redirects, legacyMedia, oldIds } = require('./content/routes.json');

try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const localOrigin = 'http://127.0.0.1:3000';
const siteOrigin = new URL(process.env.PUBLIC_URL || localOrigin);
const cacheSeconds = Number(process.env.CMS_CACHE_SECONDS ?? 15);
if (!Number.isFinite(cacheSeconds) || cacheSeconds < 0) throw new Error('CMS_CACHE_SECONDS must be zero or a positive number.');
const cms = createCms({ url: process.env.STRAPI_URL, token: process.env.STRAPI_API_TOKEN, ttl: cacheSeconds * 1000 });
const cmsOrigin = process.env.STRAPI_URL ? new URL(process.env.STRAPI_URL).origin : undefined;
const readAchievements = createAchievements({ url: process.env.STRAPI_URL, ttl: cacheSeconds * 1000 });
const readPageEdits = createPageEdits({ url: process.env.STRAPI_URL, ttl: cacheSeconds * 1000 });
const visits = createVisits({ url: process.env.STRAPI_URL, key: process.env.WEBSITE_SYNC_KEY, siteHost: siteOrigin.hostname, geoFile: process.env.GEOIP_FILE });
const app = express();
// On cPanel the app is registered under an internal path and Apache rewrites public addresses to it.
const mount = process.env.APP_MOUNT_PATH;
if (mount) app.use((req, _res, next) => {
  if (req.url === mount || req.url.startsWith(`${mount}/`) || req.url.startsWith(`${mount}?`)) {
    req.url = req.url.slice(mount.length).replace(/^(?!\/)/, '/');
    req.originalUrl = req.url;
  }
  next();
});
// Google Analytics turns on only where GA_MEASUREMENT_ID is set (the live server), so local testing isn't counted.
const gaId = /^G-[A-Z0-9]{6,14}$/.test(process.env.GA_MEASUREMENT_ID || '') ? process.env.GA_MEASUREMENT_ID : '';
const analytics = gaId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${gaId}');</script>` : '';
const pixelId = /^\d+$/.test(process.env.FB_PIXEL_ID || '') ? process.env.FB_PIXEL_ID : '';
const pixel = pixelId ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');</script>` : '';
const staticRoot = path.join(__dirname, 'public');
const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.locals.nonce = randomBytes(18).toString('base64');
  next();
});
app.use(helmet({
  // Only the site's address is shared with other sites. YouTube refuses to play embedded videos without it.
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  strictTransportSecurity: siteOrigin.protocol === 'https:' ? undefined : false,
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", (_req, res) => `'nonce-${res.locals.nonce}'`, 'https://assets.calendly.com', ...(pixelId ? ['https://connect.facebook.net'] : []), ...(gaId ? ['https://www.googletagmanager.com'] : [])],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://assets.calendly.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:', ...(cmsOrigin ? [cmsOrigin] : [])],
      mediaSrc: ["'self'", 'https:', ...(cmsOrigin ? [cmsOrigin] : [])],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      frameSrc: ['https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://calendly.com', 'https://drive.google.com', 'https://www.google.com'],
      connectSrc: ["'self'", 'https://www.gstatic.com', 'https://calendly.com', ...(pixelId ? ['https://www.facebook.com', 'https://connect.facebook.net'] : []), ...(gaId ? ['https://www.googletagmanager.com', 'https://www.google-analytics.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'] : []), ...(cmsOrigin ? [cmsOrigin] : [])],
      workerSrc: ["'self'", 'blob:'],
      upgradeInsecureRequests: siteOrigin.protocol === 'https:' ? [] : null,
    },
  },
}));

// The navigation polish stylesheet is added to every page, after the site's own styles.
const polishVersion = (() => { try { return Math.floor(require('node:fs').statSync(path.join(__dirname, 'public/assets/styles/site-polish.css')).mtimeMs); } catch { return 0; } })();
const polishLink = `<link rel="stylesheet" href="/assets/styles/site-polish.css?v=${polishVersion}">`;

function sendHtml(res, html, status = 200) {
  html = html.replace('</head>', () => `${polishLink}</head>`);
  res.set('Cache-Control', 'no-store');
  res.vary('Cookie');
  if (status === 200 && !res.req.query['swms-preview']) {
    const tags = `${visits.script}${analytics}${pixel}`;
    if (tags) html = html.replace('</head>', () => `${tags}</head>`);
  }
  res.status(status).type('html').send(html.replace(/<script(?=[\s>])/gi, `<script nonce="${res.locals.nonce}"`));
}

app.post('/_hit', visits.handler);

app.get('/healthz', async (_req, res) => {
  try {
    await cms.read();
    res.json({ status: 'ok', content: cms.source });
  } catch {
    res.status(503).json({ status: 'unavailable', content: cms.source });
  }
});

app.use(createRedirects({ url: process.env.STRAPI_URL, ttl: cacheSeconds * 1000 }));

if (cmsOrigin) app.use('/assets/media', async (req, res, next) => {
  try {
    const { replacements } = await cms.read();
    const replacement = replacements.get(`/assets/media${req.path}`);
    const uri = cms.mediaUrl(replacement);
    if (uri) {
      res.set('Cache-Control', 'no-store');
      res.redirect(302, uri);
      return;
    }
  } catch (error) {
    console.error('Could not check for a published media replacement:', error.message);
  }
  next();
});

app.use(express.static(staticRoot, {
  index: false,
  redirect: false,
  setHeaders(res, file) {
    const fingerprinted = /^[a-f0-9]{12}-/.test(path.basename(file));
    const dynamicMedia = !!cmsOrigin && file.startsWith(path.join(staticRoot, 'assets', 'media') + path.sep);
    res.setHeader('Cache-Control', dynamicMedia ? 'public, max-age=60' : fingerprinted ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
  },
}));

app.use(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.set('Allow', 'GET, HEAD').sendStatus(405);
    return;
  }
  let rawPath;
  try {
    rawPath = decodeURI(req.path);
  } catch {
    sendHtml(res, statusPage(400, 'Invalid address'), 400);
    return;
  }
  if (!rawPath.startsWith('/') || rawPath.startsWith('//') || /[\\\r\n]/.test(rawPath)) {
    sendHtml(res, statusPage(400, 'Invalid address'), 400);
    return;
  }
  const mediaAlias = own(legacyMedia, rawPath);
  if (mediaAlias) {
    res.redirect(301, mediaAlias);
    return;
  }
  const normalized = rawPath.replace(/\/+$/, '') + '/';
  const legacyId = req.query.p || req.query.page_id;
  const oldRoute = typeof legacyId === 'string' && /^\d+$/.test(legacyId) && own(oldIds, legacyId);
  const redirect = own(redirects, normalized);
  if (oldRoute || redirect) {
    res.redirect(301, oldRoute || redirect);
    return;
  }
  if (/^\/(?:wp-admin|wp-json|wp-includes|wp-content)(?:\/|$)|\.php\/?$/.test(normalized)) {
    sendHtml(res, statusPage(410, 'This address has retired'), 410);
    return;
  }
  // The article list page was retired. Old links to it, and to its numbered pages, go to the homepage.
  if (/^\/articles\/(?:page\/)?(?:[1-9]\d*\/)?$/.test(normalized)) {
    res.redirect(301, '/');
    return;
  }
  const pageMatch = /^(.*\/)page\/([1-9]\d*)\/$/.exec(normalized);
  const page = pageMatch ? Number(pageMatch[2]) : Number(req.query.page) || 1;
  const pathname = pageMatch ? pageMatch[1] : normalized;
  const route = own(routes, pathname);
  const articleMatch = /^\/post\/([^/]+)\/$/.exec(pathname);
  const isSearch = pathname === '/' && typeof req.query.s === 'string' && req.query.s.trim();
  const hasListing = pathname === '/articles/' || route?.archive;
  if ((!route && !articleMatch) || (pageMatch && !hasListing) || !Number.isSafeInteger(page) || page < 1) {
    sendHtml(res, statusPage(404, 'Page not found'), 404);
    return;
  }
  if (rawPath !== normalized) {
    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    res.redirect(301, normalized + query);
    return;
  }
  // The dashboard's Pages editor loads pages with ?swms-preview=en or id, inside a frame.
  const preview = cmsOrigin && ['en', 'id'].includes(req.query['swms-preview']) ? req.query['swms-preview'] : null;
  if (preview) {
    res.removeHeader('X-Frame-Options');
    const policy = String(res.getHeader('Content-Security-Policy') || '');
    res.set('Content-Security-Policy', policy.replace(/frame-ancestors [^;]*/, `frame-ancestors 'self' ${cmsOrigin}`));
  }
  // ?hl=en|id renders a page in that language whatever the cookie says. The language switch fetches the other
  // language this way, to swap the words on the page in place.
  const forced = ['en', 'id'].includes(req.query.hl) ? req.query.hl : null;
  const locale = preview || forced || (/(?:^|;\s*)hp_lang=id(?:;|$)/.test(req.headers.cookie || '') ? 'id' : 'en');
  const data = await cms.read();
  const canonical = new URL(normalized, siteOrigin).href;
  const entry = data.articlesBySlug.get(articleMatch?.[1]);
  let html;
  if (isSearch) {
    html = searchPage({ routes, query: req.query.s.trim().slice(0, 120), data, page, canonical, locale });
  } else if (entry) {
    html = articlePage({ entry, route, canonical, data, cms, locale });
  } else if (route && !route.article && !articleMatch) {
    const achievements = pathname === '/' ? await readAchievements() : null;
    const edits = await readPageEdits(pathname, route.idTemplate ? locale : 'en', !!preview);
    html = renderPage({ route, pathname, locale, data: { ...data, achievements }, cms, canonical, page, edits, preview: preview && cmsOrigin });
  }
  if (!html) sendHtml(res, statusPage(404, 'Page not found'), 404);
  else sendHtml(res, html);
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(error.message);
  sendHtml(res, statusPage(503, 'Please try again shortly'), 503);
});

if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const listen = process.env.PORT || '3000';
  const port = /^\d+$/.test(listen) ? Number(listen) : listen;
  const onListening = () => console.log(`Pribadi website listening on ${listen} (${cms.source} content)`);
  if (typeof port === 'number') app.listen(port, host, onListening);
  else app.listen(port, onListening);
}

module.exports = app;
