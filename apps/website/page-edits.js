'use strict';

// Staff edits from the dashboard's Pages editor. An edit is addressed by the position of a text or photo
// in the original template and remembers the original value, so it is skipped if the template changes.
const { editorControls, editorCss, renderBlock } = require('./page-blocks');

const skipTags = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe']);
// Regions filled in from other dashboard screens.
const managed = [
  '.hp-hotnews', '.hp-achieve-stats', '.hp-achieve-track',
  '.elementor-posts-container', '.elementor-accordion', '.elementor-blockquote__content',
  '.elementor-pagination', '.site-calendly',
].join(',');

function collect($) {
  const texts = [];
  const images = [];
  const skipped = new Set($(managed).toArray());
  (function walk(node) {
    for (const child of node.children || []) {
      if (child.type === 'text') {
        if (child.data.trim()) texts.push(child);
      } else if (child.type === 'tag' && !skipTags.has(child.name) && !skipped.has(child)) {
        if (child.name === 'img') images.push(child);
        walk(child);
      }
    }
  })($('main').get(0) || {});
  return { texts, images };
}

function applyPageEdits($, edits, preview) {
  if (!preview && !edits) return;
  const { texts, images } = collect($);
  texts.forEach((node, index) => {
    const original = node.data.trim();
    const edit = edits?.t?.[index];
    const applies = edit && edit.from === original && typeof edit.to === 'string';
    const [, before, after] = /^(\s*)[\s\S]*?(\s*)$/.exec(node.data);
    if (applies) node.data = before + edit.to + after;
    if (preview) {
      const marker = $('<swms-t>').attr({ 'data-n': String(index), 'data-o': original }).text(node.data);
      $(node).replaceWith(marker);
    }
  });
  images.forEach((element, index) => {
    const image = $(element);
    const original = image.attr('src') || '';
    const edit = edits?.i?.[index];
    if (edit && edit.from === original && typeof edit.to === 'string' && /^(https?:\/\/|\/)/.test(edit.to)) {
      image.attr('src', edit.to).removeAttr('srcset sizes data-src data-srcset');
    }
    if (preview) image.attr({ 'data-swms-i': String(index), 'data-swms-o': original });
  });
}

function previewScript(dashboard, locale) {
  const controls = `<script>(() => {
  const renderBlock = ${renderBlock.toString()};
  (${editorControls.toString()})(${JSON.stringify(dashboard).replace(/</g, '\\u003c')}, ${JSON.stringify(locale)});
})();</script>`;
  return `<style>${editorCss}
/* Show everything at once: the live site fades sections in on scroll. */
.hp-reveal,.elementor-invisible{opacity:1 !important;visibility:visible !important;transform:none !important;animation:none !important}
swms-t{cursor:text}
.swms-hover{outline:2px dashed #1b4792 !important;outline-offset:3px;cursor:pointer !important}
.swms-selected{outline:3px solid #1b4792 !important;outline-offset:3px}
</style>
<script>(() => {
  const dashboard = ${JSON.stringify(dashboard).replace(/</g, '\\u003c')};
  const block = 'h1,h2,h3,h4,h5,h6,p,li,a,button,td,th,figcaption,blockquote,label';
  let selected = null;
  const find = (event) => {
    for (const element of document.elementsFromPoint(event.clientX, event.clientY)) {
      if (!element.closest('main')) continue;
      const text = element.closest('swms-t');
      if (text) return text.closest(block) || text.parentElement;
      if (element.closest('.swms-block')) return null;
      if (element.matches('img[data-swms-i]')) return element;
      const owner = element.closest(block);
      if (owner && owner.querySelector('swms-t')) return owner;
    }
    return null;
  };
  let hovered = null;
  document.addEventListener('mousemove', (event) => {
    const next = find(event);
    if (next === hovered) return;
    hovered?.classList.remove('swms-hover');
    hovered = next;
    hovered?.classList.add('swms-hover');
  }, true);
  document.addEventListener('submit', (event) => event.preventDefault(), true);
  document.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const target = find(event);
    selected?.classList.remove('swms-selected');
    selected = target;
    if (!target) return;
    target.classList.add('swms-selected');
    const items = target.matches('img')
      ? [{ kind: 'i', n: target.dataset.swmsI, from: target.dataset.swmsO, value: target.getAttribute('src') }]
      : [...target.querySelectorAll('swms-t')].map((node) => ({ kind: 't', n: node.dataset.n, from: node.dataset.o, value: node.textContent.trim() }));
    parent.postMessage({ type: 'swms-select', items }, dashboard);
  }, true);
  window.addEventListener('message', (event) => {
    if (event.origin !== dashboard || event.data?.type !== 'swms-set') return;
    const { kind, n, value } = event.data;
    if (kind === 't') document.querySelectorAll('swms-t[data-n="' + Number(n) + '"]').forEach((node) => { node.textContent = value; });
    if (kind === 'i') document.querySelectorAll('img[data-swms-i="' + Number(n) + '"]').forEach((image) => { image.removeAttribute('srcset'); image.src = value; });
  });
  parent.postMessage({ type: 'swms-ready' }, dashboard);
})();</script>${controls}`;
}

function createPageEdits({ url, ttl = 15_000 }) {
  if (!url) return async () => null;
  const endpoint = new URL('api/page-overrides', `${url.replace(/\/$/, '')}/`);
  let pages = new Map();
  let expiresAt = 0;
  let pending;

  async function refresh() {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(3000), redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = new Map();
      for (const { path, locale, edits } of (await response.json()).data) {
        for (const edit of Object.values(edits?.i || {})) {
          if (typeof edit?.to === 'string' && edit.to.startsWith('/uploads/')) edit.to = new URL(`..${edit.to}`, endpoint).href;
        }
        for (const block of Object.values(edits?.s?.blocks || {})) {
          block.images = (block.images || []).map((image) => (image.startsWith('/uploads/') ? new URL(`..${image}`, endpoint).href : image));
        }
        next.set(`${locale}:${path}`, edits);
      }
      pages = next;
    } catch (error) {
      console.error('Could not refresh page edits:', error.message);
    }
    expiresAt = Date.now() + ttl;
    pending = undefined;
  }

  return async (path, locale, fresh = false) => {
    if (fresh || Date.now() >= expiresAt) await (pending ||= refresh());
    return pages.get(`${locale}:${path}`) || null;
  };
}

module.exports = { applyPageEdits, createPageEdits, previewScript };
