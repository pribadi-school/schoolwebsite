'use strict';

function cached(url, path, ttl, transform) {
  if (!url) return async () => null;
  const endpoint = new URL(`api/${path}`, `${url.replace(/\/$/, '')}/`);
  let value = null;
  let expiresAt = 0;
  let pending;

  async function refresh() {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(3000), redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      value = transform((await response.json()).data, endpoint);
    } catch (error) {
      console.error(`Could not refresh ${path}:`, error.message);
    }
    expiresAt = Date.now() + ttl;
    pending = undefined;
  }

  return async () => {
    if (Date.now() >= expiresAt) await (pending ||= refresh());
    return value;
  };
}

function createAchievements({ url, ttl = 15_000 }) {
  const tiles = cached(url, 'homepage-achievement-tiles', ttl, (data, endpoint) => data.map((tile) => ({
    ...tile,
    image: tile.image.startsWith('/uploads/') ? new URL(`..${tile.image}`, endpoint).href : tile.image,
  })));
  const numbers = cached(url, 'homepage-achievement-numbers', ttl, (data) => data);
  return async () => {
    const [tileList, totals] = await Promise.all([tiles(), numbers()]);
    return { tiles: tileList, numbers: totals };
  };
}

module.exports = { createAchievements };
