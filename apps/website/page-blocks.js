'use strict';

// Ready-made sections that staff add in the dashboard's Pages editor.
// renderBlock is also sent to the editor preview as source text, so it must not use anything outside itself.
function renderBlock(block, locale) {
  const esc = (value) => String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const url = (value) => (/^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i.test(value || '') ? esc(value) : '');
  const words = (key) => (block[locale] && block[locale][key]) || (block.en && block.en[key]) || '';
  const images = (block.images || []).map(url);
  const title = words('title') ? `<h2>${esc(words('title'))}</h2>` : '';
  const body = String(words('body')).split(/\n\s*\n/).filter((part) => part.trim())
    .map((part) => `<p>${esc(part.trim()).replace(/\n/g, '<br>')}</p>`).join('');
  const link = url(block.link);
  const button = words('button') && link ? `<a class="swms-btn" href="${link}">${esc(words('button'))}</a>` : '';
  const text = `${title}${body}${button}`;
  const empty = '<div class="swms-empty">Add a photo</div>';
  let inner;
  if (block.type === 'photo') {
    inner = `<div class="swms-split${block.side === 'right' ? ' swms-right' : ''}">${images[0] ? `<img src="${images[0]}" alt="${esc(words('title'))}" loading="lazy">` : empty}<div>${text}</div></div>`;
  } else if (block.type === 'gallery') {
    const photos = images.filter(Boolean).map((src) => `<img src="${src}" alt="" loading="lazy">`).join('');
    inner = `<div class="swms-center">${title}${body}</div><div class="swms-grid">${photos || empty}</div>`;
  } else {
    inner = `<div class="swms-center">${text}</div>`;
  }
  const bg = ['light', 'dark'].indexOf(block.bg) > -1 ? block.bg : 'white';
  return `<div class="swms-wrap swms-bg-${bg}">${inner}</div>`;
}

const blockCss = `
.swms-block{display:block;width:100%}
.swms-wrap{padding:72px 24px;color:#4a5a75;font-family:Inter,sans-serif;font-size:17px;line-height:1.75}
.swms-bg-white{background:#fff}.swms-bg-light{background:#eaf3fc}.swms-bg-dark{background:#1b4792;color:#e3ecfa}
.swms-wrap h2{margin:0 0 16px;font-size:clamp(28px,3.4vw,40px);line-height:1.2;font-weight:800;color:#14233f}
.swms-bg-dark h2{color:#fff}
.swms-wrap p{margin:0 0 14px}
.swms-center{max-width:820px;margin:0 auto;text-align:center}
.swms-split{max-width:1120px;margin:0 auto;display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center}
.swms-split img,.swms-split .swms-empty{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:18px}
.swms-right>:first-child{order:2}
.swms-grid{max-width:1120px;margin:28px auto 0;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.swms-grid img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:14px}
.swms-empty{display:grid;place-items:center;min-height:180px;border:2px dashed #9fb4d6;border-radius:14px;color:#6c7f9f}
.swms-wrap a.swms-btn{display:inline-block;margin-top:14px;padding:13px 30px;border-radius:999px;background:#1b4792;color:#fff;font-weight:700;text-decoration:none}
.swms-wrap.swms-bg-dark a.swms-btn{background:#fff;color:#1b4792}
@media(max-width:767px){.swms-wrap{padding:48px 20px}.swms-split{grid-template-columns:1fr;gap:24px}.swms-right>:first-child{order:0}}`;

// The stack of sections staff can rearrange. On the homepage the video header stays where it is.
function sectionBox($) {
  let box = $('main').first();
  const below = box.find('.hp-below-hero').first();
  if (below.length) return below;
  const parts = (node) => node.children().not('script,style,link,noscript,template');
  while (parts(box).length === 1 && parts(parts(box).first()).length) box = parts(box).first();
  return box;
}

// Run before anything else changes the page: ids are the sections' positions in the original template.
function tagSections($) {
  sectionBox($).children().not('script,style,link,noscript,template,.hp-hero-sentinel')
    .each((index, element) => { $(element).attr('data-swms-s', `o${index}`); });
}

function applyLayout($, layout, locale, preview) {
  const box = sectionBox($);
  const blocks = layout?.blocks || {};
  const found = new Map(box.children('[data-swms-s]').toArray().map((element) => [$(element).attr('data-swms-s'), element]));
  const order = (layout?.order || [...found.keys()]).filter((id) => found.has(id) || blocks[id]);
  // A section the saved order does not know about stays right after the one above it.
  let previous = null;
  for (const id of found.keys()) {
    if (!order.includes(id)) order.splice(previous ? order.indexOf(previous) + 1 : 0, 0, id);
    previous = id;
  }
  const hidden = new Set(layout?.hidden || []);
  for (const id of order) {
    const element = blocks[id]
      ? $('<section class="swms-block">').attr('data-swms-s', id).html(renderBlock(blocks[id], locale))
      : $(found.get(id));
    if (hidden.has(id) && !preview) { element.remove(); continue; }
    if (hidden.has(id)) element.attr('data-swms-hidden', '');
    box.append(element);
  }
  if (preview || Object.keys(blocks).length) $('head').append(`<style>${blockCss}</style>`);
  if (!preview) box.children('[data-swms-s]').removeAttr('data-swms-s');
}

// The editor's on-page controls. Sent to the preview as source text.
function editorControls(dashboard, locale) {
  const box = (() => {
    const first = document.querySelector('[data-swms-s]');
    return first && first.parentElement;
  })();
  if (!box) return;
  const post = (message) => parent.postMessage(message, dashboard);
  const sections = () => [...box.children].filter((element) => element.hasAttribute('data-swms-s'));
  const originals = sections().filter((element) => /^o\d+$/.test(element.dataset.swmsS));
  const described = originals.map((element) => {
    const heading = element.querySelector('h1,h2,h3');
    return { id: element.dataset.swmsS, label: ((heading && heading.textContent) || element.textContent || 'Section').replace(/\s+/g, ' ').trim().slice(0, 34) || 'Section' };
  });
  const button = (label, title, action) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.title = title;
    element.dataset.swmsAction = action;
    return element;
  };
  const bar = document.createElement('div');
  bar.className = 'swms-bar';
  const grip = button('⠿ Drag', 'Drag to move this section', 'grip');
  grip.draggable = true;
  const dup = button('⧉', 'Duplicate', 'dup');
  const remove = button('🗑', 'Delete', 'delete');
  const hide = button('👁', 'Hide or show', 'hide');
  bar.append(grip, button('↑', 'Move up', 'up'), button('↓', 'Move down', 'down'), hide, dup, remove);
  const plus = button('+ Add section', 'Add a section here', 'add');
  plus.className = 'swms-plus';
  const end = button('+ Add section', 'Add a section at the end', 'add-end');
  end.className = 'swms-end';
  const line = document.createElement('div');
  line.className = 'swms-line';
  document.body.append(bar, plus, line);
  box.append(end);
  let active = null;
  let dragged = null;
  const place = () => {
    if (!active || !active.isConnected) { bar.style.display = plus.style.display = 'none'; return; }
    const rect = active.getBoundingClientRect();
    const added = !/^o\d+$/.test(active.dataset.swmsS);
    dup.hidden = remove.hidden = !added;
    bar.style.display = plus.style.display = 'flex';
    bar.style.top = `${Math.max(8, rect.top + 8) + scrollY}px`;
    plus.style.top = `${rect.bottom - 18 + scrollY}px`;
  };
  document.addEventListener('mouseover', (event) => {
    if (event.target.closest('.swms-bar,.swms-plus')) return;
    const next = event.target.closest('[data-swms-s]');
    if (next && next !== active) { active = next; place(); }
  });
  addEventListener('scroll', place, { passive: true });
  addEventListener('resize', place);
  // Registered on window in the capture phase so the page's own click handling never sees these.
  addEventListener('click', (event) => {
    const control = event.target.closest('[data-swms-action]');
    const block = event.target.closest('.swms-block');
    if (!control && !block) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (control) {
      const action = control.dataset.swmsAction;
      if (action === 'grip') return;
      post({ type: 'swms-action', action, id: action === 'add-end' ? null : active && active.dataset.swmsS });
    } else post({ type: 'swms-action', action: 'open', id: block.dataset.swmsS });
  }, true);
  let target = null;
  grip.addEventListener('dragstart', (event) => {
    dragged = active;
    event.dataTransfer.setData('text/plain', 'section');
    event.dataTransfer.effectAllowed = 'move';
  });
  document.addEventListener('dragover', (event) => {
    if (!dragged) return;
    event.preventDefault();
    if (event.clientY < 90) scrollBy(0, -22);
    if (event.clientY > innerHeight - 90) scrollBy(0, 22);
    const over = event.target.closest('[data-swms-s]');
    if (!over) return;
    const rect = over.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    target = { id: over.dataset.swmsS, after };
    line.style.display = 'block';
    line.style.top = `${(after ? rect.bottom : rect.top) - 3 + scrollY}px`;
  });
  const stop = () => { dragged = target = null; line.style.display = 'none'; };
  document.addEventListener('drop', (event) => {
    event.preventDefault();
    if (dragged && target && target.id !== dragged.dataset.swmsS) post({ type: 'swms-action', action: 'move', id: dragged.dataset.swmsS, target: target.id, after: target.after });
    stop();
  });
  grip.addEventListener('dragend', stop);
  window.addEventListener('message', (event) => {
    if (event.origin !== dashboard || !event.data || event.data.type !== 'swms-layout') return;
    const { order, hidden, blocks, selected, scrollTo } = event.data;
    const current = new Map(sections().map((element) => [element.dataset.swmsS, element]));
    current.forEach((element, id) => { if (!/^o\d+$/.test(id) && !blocks[id]) element.remove(); });
    order.forEach((id) => {
      let element = current.get(id);
      if (blocks[id]) {
        if (!element) {
          element = document.createElement('section');
          element.className = 'swms-block';
          element.dataset.swmsS = id;
        }
        element.innerHTML = renderBlock(blocks[id], locale);
      }
      if (!element) return;
      element.toggleAttribute('data-swms-hidden', hidden.indexOf(id) > -1);
      element.classList.toggle('swms-current', id === selected);
      box.append(element);
      if (id === scrollTo) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    box.append(end);
    setTimeout(place, 60);
  });
  post({ type: 'swms-sections', sections: described });
}

const editorCss = `
[data-swms-s]{position:relative;transition:outline-color .2s;outline:2px solid transparent;outline-offset:-2px}
[data-swms-s]:hover{outline-color:#4d7fd1}
.swms-current{outline:3px solid #1b4792 !important}
[data-swms-hidden]{opacity:.32;filter:grayscale(1)}
.swms-bar,.swms-plus{position:absolute;display:none;z-index:2147483000;font:600 13px Inter,sans-serif}
.swms-bar{right:14px;gap:4px;padding:5px;border-radius:12px;background:#14233f;box-shadow:0 8px 24px #0004}
.swms-bar button{border:0;border-radius:8px;background:transparent;color:#fff;padding:7px 10px;cursor:pointer;font:inherit;line-height:1;text-transform:none;letter-spacing:0}
.swms-bar button:hover{background:#2e5cab}
.swms-bar button[hidden]{display:none}
.swms-bar [draggable=true]{cursor:grab}
.swms-plus{left:50%;transform:translateX(-50%);border:2px solid #fff;border-radius:999px;background:#1b4792;color:#fff;padding:8px 18px;cursor:pointer;box-shadow:0 6px 18px #0003}
.swms-end{display:block;width:calc(100% - 48px);margin:24px;padding:22px;border:2px dashed #1b4792;border-radius:16px;background:#1b47920f;color:#1b4792;font:700 15px Inter,sans-serif;cursor:pointer}
.swms-line{position:absolute;left:0;width:100%;height:6px;background:#1b4792;display:none;z-index:2147483000;pointer-events:none}`;

module.exports = { applyLayout, blockCss, editorControls, editorCss, renderBlock, tagSections };
