'use strict';

const seed = require('./content/seed.json');

const collections = {
  articles: ['articles', ['featureImage']],
  faqs: ['admission-faqs', []],
  highlights: ['homepage-highlights', ['image']],
  media: ['site-medias', ['file']],
};

const baseline = new Map(seed.articles.map((article) => [article.slug, article]));
const mediaByKey = new Map(seed.media.map((entry) => [entry.key, entry]));
const ordered = (a, b) => (a.position ?? 0) - (b.position ?? 0) || a.key.localeCompare(b.key);

function indexContent(data) {
  const articles = data.articles.toSorted((a, b) => Date.parse(b.originalDate) - Date.parse(a.originalDate));
  const replacements = new Map();
  const importedHashes = new Map();
  const mediaAlt = new Map();
  for (const entry of data.media) {
    for (const uri of mediaByKey.get(entry.key)?.legacyUrls || []) {
      if (entry.alternativeText) mediaAlt.set(uri, entry.alternativeText);
      if (entry.baselineHash) importedHashes.set(uri, entry.baselineHash);
      if (entry.file && entry.file.hash !== entry.baselineHash) replacements.set(uri, entry.file);
    }
  }
  return {
    ...data,
    articles,
    articlesBySlug: new Map(articles.map((article) => [article.slug, article])),
    faqs: data.faqs.toSorted(ordered),
    highlights: data.highlights.toSorted(ordered),
    replacements,
    importedHashes,
    mediaAlt,
  };
}

function createCms({ url, token, ttl = 15_000 }) {
  if (!!url !== !!token) throw new Error('Configure both STRAPI_URL and STRAPI_API_TOKEN.');
  if (!url) {
    const content = indexContent(seed);
    return { source: 'archive', read: async () => content, mediaUrl: (uri) => typeof uri === 'string' ? uri : '' };
  }
  const origin = new URL(url);
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password) throw new Error('Invalid STRAPI_URL.');
  let cached;
  let expiresAt = 0;
  let pending;

  async function request(path, params = {}) {
    const endpoint = new URL(`api/${path}`, `${origin.href.replace(/\/$/, '')}/`);
    endpoint.search = new URLSearchParams(params).toString();
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`Strapi ${path} returned HTTP ${response.status}.`);
    return response.json();
  }

  async function collection(path, mediaFields) {
    const params = { status: 'published', 'pagination[pageSize]': '100', sort: 'id:asc' };
    mediaFields.forEach((field, index) => { params[`populate[${index}]`] = field; });
    const first = await request(path, { ...params, 'pagination[page]': '1' });
    const pages = first.meta.pagination.pageCount;
    const data = first.data;
    // Limit simultaneous reads against the shared hosting account.
    for (let page = 2; page <= pages; page += 1) {
      const next = await request(path, { ...params, 'pagination[page]': String(page) });
      data.push(...next.data);
    }
    return data;
  }

  function read() {
    if (cached && Date.now() < expiresAt) return Promise.resolve(cached);
    if (pending) return pending;
    pending = Promise.all([
      request('admission', { status: 'published' }).catch((error) => {
        if (error.message === 'Strapi admission returned HTTP 404.') return { data: null };
        throw error;
      }),
      ...Object.values(collections).map(([path, fields]) => collection(path, fields)),
    ]).then(([admission, ...entries]) => {
      const data = { admission: admission.data };
      Object.keys(collections).forEach((key, index) => { data[key] = entries[index]; });
      cached = indexContent(data);
      expiresAt = Date.now() + ttl;
      return cached;
    }).finally(() => { pending = undefined; });
    return pending;
  }

  function mediaUrl(file) {
    if (typeof file === 'string') return file.startsWith('/assets/') ? file : '';
    if (!file?.url) return '';
    // Strapi may be mounted under a path, and returns upload paths with or without it.
    const base = origin.pathname.replace(/\/+$/, '');
    const resolved = new URL(file.url.startsWith('/uploads/') ? base + file.url : file.url, origin);
    if (resolved.origin !== origin.origin || !resolved.pathname.startsWith(`${base}/uploads/`)) return '';
    return resolved.href;
  }

  return { source: 'strapi', read, mediaUrl };
}

module.exports = { baseline, createCms, seed };
