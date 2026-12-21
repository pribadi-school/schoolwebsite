import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import { ArrowLeft, ChevronRight, File } from '@strapi/icons';
import './redirections.css';
import './pages.css';

const site = new URL(import.meta.env.STRAPI_ADMIN_WEBSITE_URL || 'http://127.0.0.1:3000').origin;
const endpoint = '/content-manager/collection-types/api::page-edit.page-edit';
const bilingual = true;
const pages = [
  ['/', 'Home', bilingual],
  ['/about-us/', 'About Us', bilingual],
  ['/daftar/', 'Admission', false],
  ['/elementary/', 'Elementary', bilingual],
  ['/junior-high-school/', 'Junior High School', bilingual],
  ['/senior-high-school/', 'Senior High School', bilingual],
  ['/programs/character-building/', 'Character Building', bilingual],
  ['/programs/career_planning/', 'Career Planning', bilingual],
  ['/digital-classroom-2/', 'Digital Classroom', bilingual],
  ['/prestasi/', 'Achievements', bilingual],
  ['/parents-club/', 'Parents Club', bilingual],
  ['/careers/', 'Careers', false],
];

// Uploads are stored as /uploads/... and served from wherever the dashboard is mounted.
function photoUrl(value) {
  if (value.startsWith('/uploads/')) return (window.strapi?.backendURL || '').replace(/\/+$/, '') + value;
  return /^\//.test(value) ? site + value : value;
}

function message(error, fallback) {
  if (error?.response?.status === 403) return 'Your role does not have permission to do this.';
  return error?.response?.data?.error?.message || fallback;
}

const count = (edits) => Object.keys(edits.t).length + Object.keys(edits.i).length;
const shape = (value) => ({ t: { ...value?.t }, i: { ...value?.i } });

function Editor({ path, title, hasIndonesian, locale, setLocale, onBack }) {
  const { get, post, put } = useFetchClient();
  const frame = useRef(null);
  const [row, setRow] = useState(undefined);
  const [edits, setEdits] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const editsRef = useRef(null);
  editsRef.current = edits;

  const load = useCallback(async () => {
    try {
      const { data } = await get(endpoint, { params: { page: 1, pageSize: 100 } });
      const found = data.results.find((entry) => entry.path === path && entry.locale_code === locale) || null;
      setRow(found);
      setEdits(shape(found?.current));
      setDirty(false);
      setItems([]);
    } catch (reason) {
      setError(message(reason, 'This page could not be loaded.'));
    }
  }, [get, path, locale]);
  useEffect(() => { load(); }, [load]);

  const show = useCallback((kind, n, value) => {
    frame.current?.contentWindow?.postMessage({ type: 'swms-set', kind, n, value: kind === 'i' ? photoUrl(value) : value }, site);
  }, []);

  useEffect(() => {
    function receive(event) {
      if (event.origin !== site || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'swms-select') {
        setNotice('');
        setItems(event.data.items.map((item) => {
          const edit = editsRef.current?.[item.kind]?.[item.n];
          return { ...item, value: edit ? edit.to : item.value };
        }));
      }
      if (event.data?.type === 'swms-ready' && editsRef.current) {
        for (const kind of ['t', 'i']) {
          for (const [n, edit] of Object.entries(editsRef.current[kind])) show(kind, n, edit.to);
        }
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [show]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(item, value) {
    setItems((list) => list.map((other) => (other.kind === item.kind && other.n === item.n ? { ...other, value } : other)));
    setEdits((previous) => {
      const next = shape(previous);
      if (value === item.from) delete next[item.kind][item.n];
      else next[item.kind][item.n] = { from: item.from, to: value };
      return next;
    });
    setDirty(true);
    setNotice('');
    show(item.kind, item.n, value);
  }

  async function upload(item, file) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('files', file);
      form.append('fileInfo', JSON.stringify({ name: file.name }));
      const { data } = await post('/upload', form);
      const { pathname } = new URL(data[0].url, window.location.origin);
      change(item, pathname.slice(Math.max(0, pathname.indexOf('/uploads/'))));
    } catch (reason) {
      setError(message(reason, 'The photo could not be uploaded. Please try again.'));
    }
    setBusy(false);
  }

  async function save(body, done) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (row) await put(`${endpoint}/${row.documentId}`, body);
      else await post(endpoint, { path, locale_code: locale, ...body });
      await load();
      setNotice(done);
      return true;
    } catch (reason) {
      setError(message(reason, 'This could not be saved. Please try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function publish() {
    save({ current: edits, previous: shape(row?.current) }, 'Published. It will show on the website in about 15 seconds.');
  }

  async function undo() {
    if (await save({ current: shape(row.previous), previous: shape(row.current) }, 'The previous version is back. Press Undo again to reverse this.')) {
      setRevision((value) => value + 1);
    }
  }

  function discard() {
    setEdits(shape(row?.current));
    setDirty(false);
    setItems([]);
    setRevision((value) => value + 1);
  }

  function leave(action) {
    if (!dirty || window.confirm('You have changes that are not published yet. Leave without publishing?')) action();
  }

  return (
    <main className="pg-editor" id="main-content" tabIndex={-1}>
      <header className="pg-bar">
        <button type="button" className="rd-button" onClick={() => leave(onBack)}><ArrowLeft aria-hidden="true" />Pages</button>
        <h1>{title}</h1>
        {hasIndonesian && <div className="pg-lang" role="group" aria-label="Language">
          {[['en', 'English'], ['id', 'Indonesian']].map(([code, label]) => (
            <button key={code} type="button" aria-pressed={code === locale} disabled={busy} onClick={() => { if (code !== locale) leave(() => setLocale(code)); }}>{label}</button>
          ))}
        </div>}
        <div className="pg-bar-actions">
          {dirty ? <button type="button" className="rd-button" disabled={busy} onClick={discard}>Discard</button>
            : row?.previous && <button type="button" className="rd-button" disabled={busy} onClick={undo}>Undo last publish</button>}
          <button type="button" className="rd-button rd-button--primary" disabled={busy || !dirty} onClick={publish}>Publish</button>
        </div>
      </header>
      <div className="pg-body">
        <aside className="pg-side">
          {error && <p className="rd-error" role="alert">{error}</p>}
          {notice && <p className="pg-notice" role="status">{notice}</p>}
          {!items.length && <div className="pg-help">
            <h2>Click what you want to change</h2>
            <p>Click any text or photo on the page. It opens here.</p>
            <p>Nothing changes on the website until you press <strong>Publish</strong>.</p>
            {edits && count(edits) > 0 && <p>{count(edits)} {count(edits) === 1 ? 'change' : 'changes'} on this page compared with the original.</p>}
          </div>}
          {items.map((item) => (item.kind === 'i' ? <div className="pg-item" key={`i${item.n}`}>
            <span>Photo</span>
            <img src={photoUrl(item.value)} alt="" />
            <label className="rd-button rd-button--primary pg-upload">
              {busy ? 'Uploading…' : 'Choose new photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { upload(item, event.target.files[0]); event.target.value = ''; }} />
            </label>
            {item.value !== item.from && <button type="button" className="rd-button" onClick={() => change(item, item.from)}>Use the original photo</button>}
          </div> : <div className="pg-item" key={`t${item.n}`}>
            <label>
              <span>Text</span>
              <textarea value={item.value} rows={Math.min(10, Math.max(2, Math.ceil(item.value.length / 32)))} onChange={(event) => change(item, event.target.value)} />
            </label>
            {item.value !== item.from && <button type="button" className="rd-button" onClick={() => change(item, item.from)}>Use the original text</button>}
          </div>))}
        </aside>
        {edits ? <iframe key={`${locale}-${revision}`} ref={frame} className="pg-frame" title={`${title} preview`} src={`${site}${path}?swms-preview=${locale}`} />
          : <p className="rd-empty">{error ? 'Nothing to show.' : 'Loading…'}</p>}
      </div>
    </main>
  );
}

export default function Pages() {
  const [selected, setSelected] = useState(null);
  const [locale, setLocale] = useState('en');
  if (selected) {
    const [path, title, hasIndonesian] = selected;
    return <Editor key={`${path}:${locale}`} path={path} title={title} hasIndonesian={hasIndonesian}
      locale={hasIndonesian ? locale : 'en'} setLocale={setLocale} onBack={() => setSelected(null)} />;
  }
  return (
    <main className="rd-main" id="main-content" tabIndex={-1}>
      <h1>Pages</h1>
      <section className="rd-panel" aria-labelledby="pg-list-title">
        <div><h2 id="pg-list-title">All pages</h2><p className="pg-hint">Choose a page to change its text or photos.</p></div>
        <ul className="pg-list">
          {pages.map((page) => (
            <li key={page[0]}>
              <button type="button" onClick={() => { setLocale('en'); setSelected(page); }}>
                <span className="pg-icon"><File aria-hidden="true" /></span>
                <span className="pg-name"><strong>{page[1]}</strong><small>{page[0]}</small></span>
                {page[2] && <em>EN · ID</em>}
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
