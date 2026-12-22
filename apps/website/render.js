'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { load } = require('cheerio');
const MarkdownIt = require('markdown-it');
const sanitizeHtml = require('sanitize-html');
const { baseline, seed } = require('./cms');
const { applyPageEdits, previewScript } = require('./page-edits');
const { applyLayout, tagSections } = require('./page-blocks');

const markdown = new MarkdownIt({ html: true, linkify: true });
const templates = new Map();
const templateDirectory = path.join(__dirname, 'content', 'pages');
const articleShell = 'post--changing-point.html';
const htmlOptions = {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'picture', 'source', 'figure', 'figcaption', 'details', 'summary', 'time', 'iframe', 'video', 'audio', 'section', 'aside', 'button', 'div'],
  allowedAttributes: {
    '*': ['id', 'class', 'role', 'hidden', 'aria-*', 'data-*'],
    a: ['href', 'target', 'rel', 'download'],
    img: ['src', 'srcset', 'alt', 'loading', 'decoding', 'width', 'height', 'sizes'],
    source: ['src', 'srcset', 'media', 'sizes', 'type'],
    iframe: ['src', 'title', 'loading', 'allow', 'allowfullscreen', 'width', 'height'],
    video: ['src', 'controls', 'poster', 'width', 'height'],
    audio: ['src', 'controls'],
    time: ['datetime'],
    button: ['type'],
  },
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  allowProtocolRelative: false,
  transformTags: { a: (tagName, attribs) => ({ tagName, attribs: { ...attribs, rel: 'noopener noreferrer' } }) },
};

function template(name) {
  if (!templates.has(name)) templates.set(name, fs.readFileSync(path.join(templateDirectory, name), 'utf8'));
  return load(templates.get(name));
}

function linkUrl(value) {
  if (typeof value !== 'string') return '';
  if (/^\/(?![/\\])|^#[\w-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { return ''; }
  return '';
}

function editedHtml(value, archived = '') {
  if (!value) return '';
  if (value === archived) return archived;
  return sanitizeHtml(markdown.render(value), htmlOptions);
}

const articleHref = (slug) => `/post/${encodeURIComponent(slug)}/`;
const presentDate = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Jakarta' });

function publicDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : presentDate.format(date);
}

function currentImage(cms, data, current, original) {
  if (!current) return '';
  return current.hash && original && data.importedHashes.get(original) === current.hash ? original : cms.mediaUrl(current);
}

function setImage(img, uri, text) {
  if (!img.length) return;
  if (!uri) {
    img.remove();
    return;
  }
  if (img.attr('src') !== uri) img.attr('src', uri).removeAttr('srcset sizes width height');
  if (text !== undefined) img.attr('alt', text || '');
}

function applyMediaAlt($, data) {
  if (!data.mediaAlt.size) return;
  $('img[src]').each((_, element) => {
    const image = $(element);
    const text = data.mediaAlt.get(image.attr('src'));
    if (text) image.attr('alt', text);
  });
}

function metadata($, title, canonical, description) {
  $('title').text(title);
  $('link[rel="canonical"]').attr('href', canonical);
  $('meta[property="og:url"]').attr('content', canonical);
  $('meta[property="og:title"],meta[name="twitter:title"]').attr('content', title);
  if (description) $('meta[name="description"],meta[property="og:description"]').attr('content', description);
}

function localizeHeader($, locale) {
  $('html').attr('lang', locale === 'id' ? 'id' : 'en');
  $('#oceanwp-child-language-switch-js-extra').text(`window.oceanwpChildLang = {current: "${locale}"};`);
}

function articlePage({ entry, route, canonical, data, cms, locale }) {
  const $ = template(route?.template || articleShell);
  localizeHeader($, locale);
  const original = baseline.get(entry.slug);
  const article = $('main article[id^="post-"]').first();
  metadata($, `${entry.title} – Pribadi School Depok`, canonical, entry.excerpt);
  article.find('.single-post-title, .entry-title').first().text(entry.title);
  const date = article.find('.meta-date').first();
  if (date.is('time')) {
    date.attr('datetime', entry.originalDate).text(publicDate(entry.originalDate));
  } else if (date.length) {
    date.contents().filter((_, node) => node.type === 'text').remove();
    date.append($('<time class="meta-date">').attr('datetime', entry.originalDate).text(publicDate(entry.originalDate)));
  }
  article.find('.entry-content').first().html(editedHtml(entry.bodyHtml, original?.bodyHtml));
  const thumb = article.find('.thumbnail').first();
  const img = thumb.find('img').first();
  const uri = currentImage(cms, data, entry.featureImage, original?.featureImage);
  if (uri && !img.length) thumb.append($('<img>').attr('src', uri).attr('alt', entry.featureAlt || entry.title));
  else setImage(img, uri, entry.featureAlt);
  $('meta[property="og:image"]').attr('content', uri || '');
  if (!route) {
    article.find('.meta-cat,.meta-tags,.post-tags').remove();
    $('#related-posts,.related-posts').remove();
  }
  $('a[href^="/post/"]').each((_, anchor) => {
    const match = /^\/post\/([^/]+)\/$/.exec($(anchor).attr('href'));
    const slug = match?.[1];
    if (!slug) return;
    const published = data.articlesBySlug.get(slug);
    const related = $(anchor).closest('article.related-post');
    if (related.length && !published) related.remove();
    if (published && (related.length || $(anchor).closest('.elementor-post__title').length) && $(anchor).text().trim()) $(anchor).text(published.title);
  });
  applyMediaAlt($, data);
  return $.html();
}

function admission($, data) {
  const entry = data.admission;
  const intro = $('.elementor-blockquote__content').first();
  if (!entry) {
    intro.empty();
    $('.site-calendly, #btn-whatsapp').remove();
  } else {
    intro.html(entry.introHtml === seed.admission.introHtml ? entry.introHtml : editedHtml(entry.introHtml));
    $('.site-calendly').attr('href', linkUrl(entry.scheduleUrl) || '#');
    $('.site-calendly').after($('<div class="site-admissions-details">').html(editedHtml(entry.scheduleHtml, seed.admission.scheduleHtml)));
    $('#btn-whatsapp').attr('href', linkUrl(entry.whatsAppUrl) || '#');
    $('#admission-scholarship').before($('<div class="site-admissions-details">').html(editedHtml(entry.scholarshipHtml, seed.admission.scholarshipHtml)));
  }
  const section = $('.elementor-accordion').first();
  const archivedItem = section.children('.elementor-accordion-item').first().clone();
  section.empty();
  for (const faq of data.faqs) {
    const item = archivedItem.clone();
    const questionId = `faq-${faq.key}`;
    const panelId = `${questionId}-answer`;
    const question = item.find('.elementor-tab-title');
    question.attr({ id: questionId, 'aria-controls': panelId });
    question.find('.elementor-accordion-title').text(faq.question);
    const archived = seed.faqs.find((value) => value.key === faq.key);
    const panel = item.find('.elementor-tab-content');
    panel.attr({ id: panelId, 'aria-labelledby': questionId }).html(editedHtml(faq.answerHtml, archived?.answerHtml));
    if (entry) {
      panel.find('a[href]').each((_, anchor) => {
        const link = $(anchor);
        const href = link.attr('href');
        if (href === seed.admission.registrationUrl) {
          const registration = linkUrl(entry.registrationUrl);
          if (registration) link.attr('href', registration).text(registration);
          else link.remove();
        }
        if (href === `mailto:${seed.admission.contactEmail}` && entry.contactEmail) link.attr('href', `mailto:${entry.contactEmail}`).text(entry.contactEmail);
      });
    } else {
      panel.find(`a[href="${seed.admission.registrationUrl}"], a[href^="mailto:"]`).remove();
    }
    section.append(item);
  }
}

function highlights($, data, cms, locale) {
  const track = $('.hp-hotnews-track');
  const dots = $('.hp-hotnews-dots');
  const sample = track.children().first().clone();
  const dotSample = dots.children().first().clone();
  const stage = $('.hp-hotnews-stage');
  track.empty();
  dots.empty();
  if (!data.highlights.length) {
    $('.hp-hotnews').remove();
    return;
  }
  data.highlights.forEach((entry, index) => {
    const slide = sample.clone();
    const dot = dotSample.clone();
    const title = locale === 'id' ? entry.titleId : entry.titleEn;
    const alt = locale === 'id' ? entry.altId : entry.altEn;
    const original = seed.highlights.find((highlight) => highlight.key === entry.key);
    const img = slide.find('img');
    const id = `hp-hotnews-panel-${index}`;
    slide.attr({ id, 'aria-hidden': String(index !== 0), 'aria-labelledby': `${id}-tab`, 'data-hp-news-index': String(index) });
    dot.attr({ id: `${id}-tab`, 'aria-controls': id, 'aria-selected': String(index === 0), tabindex: index === 0 ? '0' : '-1', 'data-hp-hotnews-dot': String(index) });
    slide.attr('aria-label', `${index + 1} / ${data.highlights.length}`).attr('style', `--k: ${index};`);
    slide.toggleClass('is-active', index === 0);
    dot.toggleClass('is-active', index === 0).find('.screen-reader-text').text(title);
    setImage(img, currentImage(cms, data, entry.image, original?.image), alt);
    const heading = slide.find('.hp-hotnews-title').text(title);
    const href = linkUrl(entry.linkUrl);
    if (href) heading.empty().append($('<a>').attr('href', href).text(title));
    track.append(slide);
    dots.append(dot);
  });
  stage.attr('data-hp-hotnews-count', String(data.highlights.length));
}

function achievements($, tiles, locale) {
  // No data means the dashboard is unreachable or not set up yet: keep the archived tiles.
  if (!tiles?.length) return;
  const track = $('.hp-achieve-track').first();
  const sample = track.children('.hp-achieve-tile').first().clone();
  if (!sample.length) return;
  track.empty();
  tiles.forEach((entry, index) => {
    const tile = sample.clone();
    const title = locale === 'id' ? entry.titleId : entry.titleEn;
    const href = linkUrl(entry.linkUrl);
    if (href) tile.attr('href', href);
    else tile.removeAttr('href target');
    tile.attr('style', `animation-delay: ${index * 80}ms;`);
    setImage(tile.find('img'), entry.image, `${entry.name} - ${title}`);
    tile.find('.hp-achieve-tile-title').text(title);
    tile.find('.hp-achieve-tile-name').text(entry.name);
    track.append(tile);
  });
}

// The photo row loops by sliding past one full group of photos and jumping back, so it needs two identical
// groups side by side, and one group must be wider than the screen or a gap shows before it jumps back.
// A short list is repeated until a group holds enough photos to fill a very wide screen.
const loopTiles = 14;
function loopAchievements($) {
  const track = $('.hp-achieve-track').first();
  const tiles = track.children('.hp-achieve-tile');
  const unique = new Set(tiles.toArray().map((tile) => $(tile).find('img').attr('src')));
  if (tiles.length < 2 || unique.size !== tiles.length) return; // already has its second copy
  const group = [];
  const repeats = Math.max(1, Math.ceil(loopTiles / tiles.length));
  for (let round = 0; round < repeats; round += 1) tiles.each((_, tile) => group.push(tile));
  track.empty();
  for (let copy = 0; copy < 2; copy += 1) {
    group.forEach((tile) => {
      const clone = $(tile).clone();
      if (copy) clone.attr({ 'aria-hidden': 'true', tabindex: '-1' });
      track.append(clone);
    });
  }
  // The strip's speed is one group per pass. Lengthen the pass in step so the photos keep their original pace.
  if (repeats > 1) {
    const scope = ':is(#homepage-custom, #story-page) .hp-achieve-strip';
    $('head').append(`<style>${scope}{--hp-achieve-duration:${42 * repeats}s}@media only screen and (max-width:767px){${scope}{--hp-achieve-duration:${24 * repeats}s}}</style>`);
  }
}

function achievementNumbers($, numbers) {
  const fields = $('.hp-achieve-stats').first().find('.hp-achieve-stat-number');
  if (!numbers || fields.length !== 4) return;
  const parts = [numbers.international, numbers.national, numbers.regional];
  if (!parts.every((value) => Number.isSafeInteger(value) && value >= 0)) return;
  [parts[0] + parts[1] + parts[2], ...parts].forEach((value, index) => fields.eq(index).attr('data-count-to', String(value)));
}

function pager($, root, page, count, search = '') {
  const nav = $('<nav class="site-pagination" aria-label="Pagination">');
  const url = (p) => search ? `/?s=${encodeURIComponent(search)}&page=${p}` : (p === 1 ? root : `${root}page/${p}/`);
  if (page > 1) nav.append($('<a rel="prev">').attr('href', url(page - 1)).text('Previous'));
  nav.append($('<span>').text(`${page} / ${count}`));
  if (page < count) nav.append($('<a rel="next">').attr('href', url(page + 1)).text('Next'));
  return nav;
}

function listing($, data, cms, root, page) {
  const candidates = root === '/articles/' ? data.articles : data.articles.filter((article) => article.categories?.some((category) => category.path === root));
  const container = $('.elementor-posts-container').first();
  const size = container.children('article').length || 12;
  const count = Math.max(1, Math.ceil(candidates.length / size));
  if (page > count) return false;
  const sample = container.children('article').first().clone();
  container.empty();
  for (const entry of candidates.slice((page - 1) * size, page * size)) {
    const card = sample.clone();
    card.find('a').attr('href', articleHref(entry.slug));
    card.find('.elementor-post__title').first().find('a').text(entry.title);
    card.find('.elementor-post__excerpt').empty().append($('<p>').text(entry.excerpt || ''));
    card.find('.elementor-post-date').text(publicDate(entry.originalDate));
    const img = card.find('.elementor-post__thumbnail img').first();
    const uri = currentImage(cms, data, entry.featureImage, baseline.get(entry.slug)?.featureImage);
    if (img.length) setImage(img, uri, entry.featureAlt);
    else if (uri) card.prepend($('<a>').attr('href', articleHref(entry.slug)).append($('<img>').attr({ src: uri, alt: entry.featureAlt || '', loading: 'lazy' })));
    if (!uri) card.find('.elementor-post__thumbnail__link').remove();
    const badge = card.find('.elementor-post__badge');
    if (entry.categories?.[0]) badge.text(entry.categories[0].title || '');
    else badge.remove();
    container.append(card);
  }
  $('.elementor-pagination').remove();
  if (!candidates.length) container.after($('<p class="site-results">').text('No published articles.'));
  if (count > 1) container.after(pager($, root, page, count));
  $('.elementor-search-form').attr('action', '/');
  return true;
}

function searchPage({ routes, query, data, page, canonical, locale }) {
  const $ = template('articles.html');
  localizeHeader($, locale);
  const size = 12;
  const term = query.toLocaleLowerCase();
  const results = data.articles.filter((entry) => `${entry.title} ${entry.excerpt || ''}`.toLocaleLowerCase().includes(term))
    .map((entry) => ({ title: entry.title, href: articleHref(entry.slug), summary: entry.excerpt }));
  for (const [href, entry] of Object.entries(routes)) {
    if (!entry.summary || !`${entry.title} ${entry.summary}`.toLocaleLowerCase().includes(term)) continue;
    results.push({ title: entry.title, href, summary: entry.summary });
  }
  const count = Math.max(1, Math.ceil(results.length / size));
  if (page > count) return null;
  const main = $('main').first();
  const panel = $('<section class="site-results">').append($('<h1>').text(`Search results for “${query}”`));
  if (!results.length) panel.append($('<p>').text('No matches found.'));
  const list = $('<ul>');
  for (const result of results.slice((page - 1) * size, size * page)) {
    list.append($('<li>').append($('<a>').attr('href', result.href).text(result.title), $('<p>').text(result.summary || '')));
  }
  main.empty().append(panel.append(list));
  if (count > 1) panel.append(pager($, '/', page, count, query));
  metadata($, 'Search – Pribadi School Depok', canonical);
  return $.html();
}

function renderPage({ route, pathname, locale, data, cms, canonical, page, edits, preview }) {
  const $ = template(locale === 'id' && route.idTemplate ? route.idTemplate : route.template);
  // Before anything else changes the template, because edits are addressed by position in it.
  applyPageEdits($, edits, !!preview);
  const arrange = !!preview || !!edits?.s;
  if (arrange) tagSections($);
  if (preview) $('body').append(previewScript(preview, locale));
  localizeHeader($, locale);
  metadata($, route.title, canonical);
  if (pathname === '/') {
    highlights($, data, cms, locale);
    achievements($, data.achievements?.tiles, locale);
    loopAchievements($);
    achievementNumbers($, data.achievements?.numbers);
  }
  if (pathname === '/daftar/') admission($, data);
  if ((pathname === '/articles/' || route.archive) && !listing($, data, cms, pathname, page)) return null;
  if (arrange) applyLayout($, edits?.s, locale, !!preview);
  applyMediaAlt($, data);
  return $.html();
}

function statusPage(code, label) {
  const $ = template('articles.html');
  $('main').first().empty().append($('<section class="site-results">').append($('<h1>').text(label), $('<a href="/">').text('Pribadi School Depok homepage')));
  $('title').text(`${code} – Pribadi School Depok`);
  $('link[rel="canonical"]').remove();
  return $.html();
}

module.exports = { articlePage, renderPage, searchPage, statusPage };
