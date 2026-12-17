import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, useFetchClient } from '@strapi/strapi/admin';
import {
  ArrowClockwise, ArrowLineLeft, ArrowLineRight, ArrowRight, Calendar, CheckCircle,
  ChevronRight, Clock, Cog, ExternalLink, File, Folder, GridFour, Layout, List, Plus,
  Question, SignOut, Sparkle,
} from '@strapi/icons';
import crest from './extensions/pribadi-crest.png';
import './overview.css';

const slug = (name) => `api::${name}.${name}`;
const collection = (name) => `/content-manager/collection-types/${slug(name)}`;
const admissions = `/content-manager/single-types/${slug('admission')}`;
const mediaLibrary = '/plugins/upload';
const articleStatus = (status) => `${collection('article')}?${new URLSearchParams({ 'filters[$and][0][__status][$eq]': status })}`;
const editorPermission = (operation) => `plugin::content-manager.explorer.${operation}`;
const schoolCollections = {
  [slug('article')]: 'Articles', [slug('admission')]: 'Admissions',
  [slug('admission-faq')]: 'Admission FAQs', [slug('homepage-highlight')]: 'Homepage highlights',
  [slug('site-media')]: 'Site media',
};
const countParams = { page: 1, pageSize: 1 };
const number = new Intl.NumberFormat('en-ID');
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
const today = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta',
});

function useOverviewData(access) {
  const { get } = useFetchClient();
  const [state, setState] = useState({ pending: true, results: {}, error: false });
  const [revision, setRevision] = useState(0);
  const { articles, faqs, media } = access;
  useEffect(() => {
    const controller = new AbortController();
    const count = (path, filters = {}) => get(path, {
      params: { ...countParams, ...filters }, signal: controller.signal,
    }).then(({ data }) => data.pagination.total);
    const queue = [
      ['recent', get('/content-manager/homepage/recent-documents?action=update', { signal: controller.signal })
        .then(({ data }) => (data.data || []).filter((item) => Object.hasOwn(schoolCollections, item.contentTypeUid)))],
    ];
    if (articles) {
      queue.push(
        ['articles', count(collection('article'))],
        ['published', count(collection('article'), { status: 'published' })],
        ['draft', count(collection('article'), { status: 'draft', publicationFilter: 'never-published' })],
        ['modified', count(collection('article'), { publicationStatusFilter: 'published-modified' })],
      );
    }
    if (faqs) queue.push(['faqs', count(collection('admission-faq'))]);
    if (media) queue.push(['media', count('/upload/files')]);
    Promise.allSettled(queue.map(([, request]) => request)).then((responses) => {
      if (controller.signal.aborted) return;
      const results = Object.fromEntries(responses.flatMap((value, index) => value.status === 'fulfilled'
        ? [[queue[index][0], value.value]] : []));
      setState({ pending: false, results, error: responses.some(({ status }) => status === 'rejected') });
    });
    return () => controller.abort();
  }, [articles, faqs, media, get, revision]);

  return { ...state, refresh: () => {
    setState((previous) => ({ ...previous, pending: true }));
    setRevision((previous) => previous + 1);
  } };
}

function Sidebar({ user, items, logout, collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  const fullName = [user?.firstname, user?.lastname].filter(Boolean).join(' ') || user?.username || 'Staff';
  const initials = fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const roles = user?.roles?.map((role) => role.name).join(', ') || 'Website staff';
  const toggleText = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = collapsed ? ArrowLineRight : ArrowLineLeft;
  return (
    <aside className="school-sidebar" id="school-sidebar" data-mobile-open={mobileOpen} aria-label="Website dashboard navigation">
      <Link to="/" className="school-brand" aria-label="Pribadi School Depok overview">
        <img src={crest} alt="" width="44" height="44" />
        <span className="school-side-text"><strong>PRIBADI</strong><small>SCHOOL DEPOK</small></span>
      </Link>
      <Link className="school-account" to="/me" title="My profile" onClick={() => setMobileOpen(false)}>
        <span className="school-avatar" aria-hidden="true">{initials}</span>
        <span className="school-side-text"><strong>{fullName}</strong><small>{roles}</small></span>
      </Link>
      <nav aria-label="Website content" className="school-navigation">
        <Link className="school-nav-item is-current" to="/" aria-current="page" aria-label="Overview" title="Overview" onClick={() => setMobileOpen(false)}>
          <GridFour aria-hidden="true" /><span className="school-side-text">Overview</span>
        </Link>
        {items.map(({ label, href, Icon }) => (
          <Link className="school-nav-item" key={href} to={href} aria-label={label} title={label} onClick={() => setMobileOpen(false)}>
            <Icon aria-hidden="true" /><span className="school-side-text">{label}</span>
          </Link>
        ))}
      </nav>
      <div className="school-sidebar-bottom">
        <Link className="school-nav-item" to="/settings/application-infos" aria-label="Settings" title="Settings">
          <Cog aria-hidden="true" /><span className="school-side-text">Settings</span>
        </Link>
        <button className="school-nav-item school-collapse" type="button" aria-controls="school-sidebar" aria-label={toggleText} title={toggleText} onClick={() => setCollapsed(!collapsed)}>
          <ToggleIcon aria-hidden="true" /><span className="school-side-text">{toggleText}</span>
        </button>
        <button className="school-nav-item" type="button" aria-label="Log out" title="Log out" onClick={() => logout()}>
          <SignOut aria-hidden="true" /><span className="school-side-text">Log out</span>
        </button>
      </div>
    </aside>
  );
}

function Metric({ item, value, pending }) {
  const { Icon, tone, label, href, description } = item;
  return (
    <Link to={href} className={`school-metric school-metric--${tone}`}>
      <span className="school-metric-heading"><span>{label}</span><Icon aria-hidden="true" /></span>
      <strong>{Number.isFinite(value) ? number.format(value) : '—'}</strong>
      <span className="school-metric-note">{pending && value === undefined ? 'Loading' : description}</span>
    </Link>
  );
}

function Pipeline({ stats, available }) {
  const hasCounts = available && ['published', 'draft', 'modified'].every((key) => Number.isFinite(stats[key]));
  const rows = hasCounts ? [
    ['Drafts', stats.draft, 'draft', 'draft'],
    ['Unpublished changes', stats.modified, 'modified', 'published-modified'],
    ['Published and up to date', Math.max(0, stats.published - stats.modified), 'published', 'published-unmodified'],
  ] : [];
  const total = rows.reduce((sum, row) => sum + row[1], 0);
  return (
    <section className="school-panel school-pipeline" aria-labelledby="school-workflow">
      <div className="school-panel-heading">
        <h2 id="school-workflow">Publishing workflow</h2>
        <CheckCircle aria-hidden="true" />
      </div>
      {hasCounts ? <div className="school-workflow-rows">
        {rows.map(([label, count, tone, status]) => (
          <Link className="school-workflow-row" key={tone} to={articleStatus(status)}>
            <div><span>{label}</span><strong>{number.format(count)}</strong></div>
            <progress className={`school-progress school-progress--${tone}`} max={total || 1} value={count} aria-label={label} />
          </Link>
        ))}
      </div> : <p className="school-empty">{available ? 'Article counts will appear here when available.' : 'Article status is unavailable for this role.'}</p>}
    </section>
  );
}

function RecentEntries({ entries = [], pending }) {
  return (
    <section className="school-panel school-recent" aria-labelledby="school-recent">
      <div className="school-panel-heading"><h2 id="school-recent">Recently edited</h2><Clock aria-hidden="true" /></div>
      {entries.length ? <ul className="school-list">
        {entries.slice(0, 4).map((entry) => {
          const href = entry.kind === 'singleType' ? `/content-manager/single-types/${entry.contentTypeUid}`
            : `/content-manager/collection-types/${entry.contentTypeUid}/${encodeURIComponent(entry.documentId)}`;
          const title = entry.title === entry.documentId ? schoolCollections[entry.contentTypeUid] : String(entry.title || schoolCollections[entry.contentTypeUid]);
          return <li key={`${entry.contentTypeUid}:${entry.documentId}`}>
            <Link to={href}>
              <span className="school-list-icon"><File aria-hidden="true" /></span>
              <span className="school-list-copy"><strong>{title}</strong><small>{schoolCollections[entry.contentTypeUid]}</small></span>
              {entry.updatedAt && !Number.isNaN(Date.parse(entry.updatedAt)) && <time dateTime={entry.updatedAt}>{day.format(new Date(entry.updatedAt))}</time>}
              <ChevronRight className="school-list-arrow" aria-hidden="true" />
            </Link>
          </li>;
        })}
      </ul> : <p className="school-empty">{pending ? 'Loading recent activity…' : 'No recent edits are available.'}</p>}
    </section>
  );
}

function QuickAccess({ links }) {
  return (
    <section className="school-panel" aria-labelledby="school-quick-access">
      <div className="school-panel-heading"><h2 id="school-quick-access">Quick access</h2><Sparkle aria-hidden="true" /></div>
      {links.length ? <ul className="school-list school-shortcuts">
        {links.map(({ href, Icon, label, detail }) => <li key={href}>
          <Link to={href}>
            <span className="school-list-icon"><Icon aria-hidden="true" /></span>
            <span className="school-list-copy"><strong>{label}</strong><small>{detail}</small></span>
            <ChevronRight className="school-list-arrow" aria-hidden="true" />
          </Link>
        </li>)}
      </ul> : <p className="school-empty">No website content shortcuts are available for this role.</p>}
    </section>
  );
}

function websiteUrl(raw) {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export default function Overview() {
  const user = useAuth('SchoolOverview', (state) => state.user);
  const permissions = useAuth('SchoolOverviewPermissions', (state) => state.permissions);
  const logout = useAuth('SchoolOverviewLogout', (state) => state.logout);
  const can = (action, subject) => permissions?.some((entry) => entry.action === action && (!subject || entry.subject === subject));
  const read = (name) => Boolean(can(editorPermission('read'), slug(name)));
  const access = { articles: read('article'), faqs: read('admission-faq'), media: Boolean(can('plugin::upload.read')) };
  const manageAdmissions = read('admission');
  const addArticle = can(editorPermission('create'), slug('article'));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { results, pending, error, refresh } = useOverviewData(access);
  const preview = websiteUrl(import.meta.env.STRAPI_ADMIN_WEBSITE_URL);
  const sidebarItems = [
    access.articles && { label: 'Articles', href: collection('article'), Icon: File, detail: 'News and school stories' },
    manageAdmissions && { label: 'Admissions', href: admissions, Icon: Calendar, detail: 'Registration and contact details' },
    access.faqs && { label: 'Admission FAQs', href: collection('admission-faq'), Icon: Question, detail: 'Questions and answers for families' },
    read('homepage-highlight') && { label: 'Homepage highlights', href: collection('homepage-highlight'), Icon: Layout, detail: 'Bilingual homepage carousel' },
    access.media && { label: 'Media Library', href: mediaLibrary, Icon: Folder, detail: 'Images, videos, and files' },
    read('site-media') && { label: 'Site media', href: collection('site-media'), Icon: Folder, detail: 'Replace media already used on the site' },
  ].filter(Boolean);
  const metrics = [
    access.articles && { key: 'articles', label: 'Articles', description: 'All school stories', tone: 'azure', href: collection('article'), Icon: File },
    access.articles && { key: 'published', label: 'Published articles', description: 'Visible on the website', tone: 'navy', href: articleStatus('published'), Icon: CheckCircle },
    access.faqs && { key: 'faqs', label: 'Admission FAQs', description: 'Questions and answers', tone: 'periwinkle', href: collection('admission-faq'), Icon: Question },
    access.media && { key: 'media', label: 'Media files', description: 'In the Media Library', tone: 'cobalt', href: mediaLibrary, Icon: Folder },
  ].filter(Boolean);
  return (
    <div className="school-dashboard" data-collapsed={collapsed}>
      <div className="school-mobile-top">
        <button type="button" aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-controls="school-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><List aria-hidden="true" /></button>
        <Link to="/"><img src={crest} alt="" width="23" height="23" />Pribadi School Depok</Link>
      </div>
      <Sidebar user={user} logout={logout} items={sidebarItems} collapsed={collapsed} setCollapsed={setCollapsed} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <main className="school-main" id="main-content" tabIndex={-1}>
        <header className="school-heading">
          <div><p className="school-date"><Calendar aria-hidden="true" />{today.format(new Date())}</p><h1>Website overview</h1></div>
          <div className="school-heading-actions">
            <button type="button" className="school-icon-button" onClick={refresh} disabled={pending} aria-label="Refresh overview" title="Refresh overview"><ArrowClockwise aria-hidden="true" /></button>
            {preview && <a className="school-preview" href={preview} target="_blank" rel="noreferrer">View website <ExternalLink aria-hidden="true" /></a>}
          </div>
        </header>
        {error && <p className="school-notice" role="status">Some dashboard information is unavailable. Use Refresh overview to try again.</p>}
        {metrics.length > 0 && <section className="school-metrics" aria-label="Website content totals" aria-busy={pending}>
          {metrics.map((item) => <Metric key={item.key} item={item} value={results[item.key]} pending={pending} />)}
        </section>}
        <div className="school-middle-grid">
          <section className="school-hero" aria-labelledby="school-hero-title">
            <div className="school-hero-content">
              <p className="school-hero-label"><Sparkle aria-hidden="true" /> Pribadi School Depok</p>
              <h2 id="school-hero-title">Keep families up to date.</h2>
              <p>Publish school news, update admissions, and choose what appears on the homepage.</p>
              <div className="school-hero-actions">
                {addArticle && <Link to={`${collection('article')}/create`} className="school-hero-primary"><Plus aria-hidden="true" /> New article</Link>}
                {manageAdmissions && <Link to={admissions} className="school-hero-secondary">Edit admissions <ArrowRight aria-hidden="true" /></Link>}
              </div>
            </div>
          </section>
          <Pipeline stats={results} available={access.articles} />
        </div>
        <div className="school-bottom-grid">
          <RecentEntries entries={results.recent} pending={pending} />
          <QuickAccess links={sidebarItems.filter(({ label }) => ['Admissions', 'Homepage highlights', 'Media Library'].includes(label))} />
        </div>
      </main>
    </div>
  );
}
