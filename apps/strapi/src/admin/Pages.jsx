import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import { ArrowLeft, ChevronRight, File } from '@strapi/icons';
import { BlockForm, Picker, SectionList, newBlock } from './Sections';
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

const shape = (value) => ({
  t: { ...value?.t },
  i: { ...value?.i },
  s: { order: value?.s?.order ? [...value.s.order] : null, hidden: [...(value?.s?.hidden || [])], blocks: { ...value?.s?.blocks } },
});
const count = (edits) => Object.keys(edits.t).length + Object.keys(edits.i).length + Object.keys(edits.s.blocks).length + edits.s.hidden.length;

// The saved order, plus any section it does not mention, each kept after the one above it.
function fullOrder(layout, originals) {
  const order = (layout.order || originals).filter((id) => originals.includes(id) || layout.blocks[id]);
  let previous = null;
  for (const id of originals) {
    if (!order.includes(id)) order.splice(previous ? order.indexOf(previous) + 1 : 0, 0, id);
    previous = id;
  }
  for (const id of Object.keys(layout.blocks)) if (!order.includes(id)) order.push(id);
  return order;
}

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
  const [sections, setSections] = useState([]);
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(null);
  const [scrollTo, setScrollTo] = useState(null);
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

  const originals = sections.map((section) => section.id);
  const labels = Object.fromEntries(sections.map((section) => [section.id, section.label]));
  const order = edits ? fullOrder(edits.s, originals) : [];

  function arrange(update) {
    setEdits((previous) => {
      const next = shape(previous);
      next.s.order = fullOrder(next.s, originals);
      update(next.s);
      return next;
    });
    setDirty(true);
    setNotice('');
  }

  function move(id, target, after) {
    arrange((layout) => {
      layout.order = layout.order.filter((other) => other !== id);
      layout.order.splice(layout.order.indexOf(target) + (after ? 1 : 0), 0, id);
    });
    setScrollTo(id);
  }

  function step(id, by) {
    const target = order[order.indexOf(id) + by];
    if (target) move(id, target, by > 0);
  }

  function toggle(id) {
    arrange((layout) => {
      layout.hidden = layout.hidden.includes(id) ? layout.hidden.filter((other) => other !== id) : [...layout.hidden, id];
    });
  }

  function insert(block) {
    const id = `b${Date.now().toString(36)}`;
    const { after } = adding || {};
    arrange((layout) => {
      layout.blocks[id] = block;
      const at = after ? layout.order.indexOf(after) + 1 : layout.order.length;
      layout.order.splice(at, 0, id);
    });
    setAdding(null);
    setSelected(id);
    setScrollTo(id);
    setItems([]);
  }

  function duplicate(id) {
    const copy = JSON.parse(JSON.stringify(edits.s.blocks[id]));
    const copyId = `b${Date.now().toString(36)}`;
    arrange((layout) => {
      layout.blocks[copyId] = copy;
      layout.order.splice(layout.order.indexOf(id) + 1, 0, copyId);
    });
    setSelected(copyId);
    setScrollTo(copyId);
  }

  function destroy(id) {
    if (!window.confirm('Delete this section?')) return;
    arrange((layout) => {
      delete layout.blocks[id];
      layout.order = layout.order.filter((other) => other !== id);
      layout.hidden = layout.hidden.filter((other) => other !== id);
    });
    setSelected(null);
  }

  function open(id) {
    setSelected(id);
    setItems([]);
    setScrollTo(id);
  }

  const action = useRef(null);
  action.current = (data) => {
    if (data.action === 'add') setAdding({ after: data.id });
    else if (data.action === 'add-end') setAdding({ after: null });
    else if (data.action === 'up') step(data.id, -1);
    else if (data.action === 'down') step(data.id, 1);
    else if (data.action === 'move') move(data.id, data.target, data.after);
    else if (data.action === 'hide') toggle(data.id);
    else if (data.action === 'dup' && edits.s.blocks[data.id]) duplicate(data.id);
    else if (data.action === 'delete' && edits.s.blocks[data.id]) destroy(data.id);
    else if (data.action === 'open') { setSelected(data.id); setItems([]); }
  };

  // Keep the preview showing the sections as they are now.
  useEffect(() => {
    if (!edits || !sections.length) return;
    const blocks = Object.fromEntries(Object.entries(edits.s.blocks)
      .map(([id, block]) => [id, { ...block, images: (block.images || []).map(photoUrl) }]));
    frame.current?.contentWindow?.postMessage({ type: 'swms-layout', order: fullOrder(edits.s, sections.map((section) => section.id)), hidden: edits.s.hidden, blocks, selected, scrollTo }, site);
    if (scrollTo) setScrollTo(null);
  }, [edits, sections, selected]);

  async function uploadToBlock(files) {
    if (!files.length) return;
    setBusy(true);
    setError('');
    try {
      const added = [];
      for (const file of files) {
        const form = new FormData();
        form.append('files', file);
        form.append('fileInfo', JSON.stringify({ name: file.name }));
        const { data } = await post('/upload', form);
        const { pathname } = new URL(data[0].url, window.location.origin);
        added.push(pathname.slice(Math.max(0, pathname.indexOf('/uploads/'))));
      }
      const id = selected;
      setEdits((previous) => {
        const next = shape(previous);
        const block = next.s.blocks[id];
        if (block) next.s.blocks[id] = { ...block, images: block.type === 'gallery' ? [...(block.images || []), ...added] : added.slice(0, 1) };
        return next;
      });
      setDirty(true);
    } catch (reason) {
      setError(message(reason, 'The photo could not be uploaded. Please try again.'));
    }
    setBusy(false);
  }

  const show = useCallback((kind, n, value) => {
    frame.current?.contentWindow?.postMessage({ type: 'swms-set', kind, n, value: kind === 'i' ? photoUrl(value) : value }, site);
  }, []);

  useEffect(() => {
    function receive(event) {
      if (event.origin !== site || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'swms-sections') setSections(event.data.sections);
      if (event.data?.type === 'swms-action') action.current(event.data);
      if (event.data?.type === 'swms-select') {
        setSelected(null);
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
      // Sections are the same in both languages, so the other language gets the same arrangement.
      if (hasIndonesian) {
        const code = locale === 'en' ? 'id' : 'en';
        const { data } = await get(endpoint, { params: { page: 1, pageSize: 100 } });
        const other = data.results.find((entry) => entry.path === path && entry.locale_code === code);
        const next = { current: { ...shape(other?.current), s: body.current.s }, previous: shape(other?.current) };
        if (other) await put(`${endpoint}/${other.documentId}`, next);
        else await post(endpoint, { path, locale_code: code, ...next });
      }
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
          {!items.length && edits && selected && edits.s.blocks[selected] && <BlockForm
            block={edits.s.blocks[selected]} locale={locale} busy={busy} photoUrl={photoUrl}
            onChange={(block) => arrange((layout) => { layout.blocks[selected] = block; })}
            onUpload={uploadToBlock} onBack={() => setSelected(null)} onDuplicate={() => duplicate(selected)} onDelete={() => destroy(selected)} />}
          {!items.length && edits && !(selected && edits.s.blocks[selected]) && <SectionList
            order={order} labels={labels} blocks={edits.s.blocks} hidden={edits.s.hidden} selected={selected}
            onSelect={open} onMove={move} onHide={toggle} onAdd={() => setAdding({ after: null })} />}
          {items.length > 0 && <button type="button" className="pg-back" onClick={() => setItems([])}>← All sections</button>}
          {!items.length && !selected && <div className="pg-help">
            <p>To change words or a photo, click them on the page.</p>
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
        {adding && <Picker onPick={(type) => insert(newBlock(type))} onClose={() => setAdding(null)} />}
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
