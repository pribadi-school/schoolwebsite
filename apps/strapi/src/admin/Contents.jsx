import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import { ArrowLeft, ArrowRight, Pencil, Plus, Trash } from '@strapi/icons';
import './redirections.css';
import './contents.css';

const site = (import.meta.env.STRAPI_ADMIN_WEBSITE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const uid = (name) => `/content-manager/collection-types/api::${name}.${name}`;

// One entry per editable homepage section.
const sections = [
  {
    id: 'slider', label: 'Photo slider', hint: 'The big photos with a headline on the homepage.',
    endpoint: uid('homepage-highlight'), publish: true, wide: true,
    fields: [['titleEn', 'Headline (English)', true], ['titleId', 'Headline (Indonesian)', true], ['linkUrl', 'Link when clicked (optional)', false]],
    title: (row) => row.titleEn,
    preview: (row) => row.image?.url,
    photoValue: (file) => file.id,
  },
  {
    id: 'achievements', label: 'Achievements', hint: 'The row of students and their awards on the homepage.',
    endpoint: uid('homepage-achievement'), publish: false, wide: false,
    fields: [['name', 'Student name', true], ['titleEn', 'Achievement (English)', true], ['titleId', 'Achievement (Indonesian)', true], ['linkUrl', 'Link when clicked (optional)', false]],
    title: (row) => `${row.name} · ${row.titleEn}`,
    preview: (row) => row.image,
    photoValue: (file) => file.url,
  },
];

const numbersTab = { id: 'numbers', label: 'Numbers' };
const numberFields = [['international', 'International'], ['national', 'National'], ['regional', 'Regional']];
const numbersEndpoint = '/content-manager/single-types/api::homepage-stat.homepage-stat';

function Numbers() {
  const { get, put } = useFetchClient();
  const [values, setValues] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    let current = true;
    // Until someone saves for the first time, the website shows these archived numbers.
    const archived = { international: 129, national: 190, regional: 362 };
    get(numbersEndpoint).then(({ data }) => data.data || data, (reason) => {
      if ((reason?.status ?? reason?.response?.status ?? reason?.response?.data?.error?.status) === 404) return archived;
      throw reason;
    }).then((row) => {
      if (current) setValues(Object.fromEntries(numberFields.map(([key]) => [key, String(row?.[key] ?? archived[key])])));
    }, (reason) => { if (current) setError(message(reason, 'The numbers could not be loaded.')); });
    return () => { current = false; };
  }, [get]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setStatus('saving');
    try {
      await put(numbersEndpoint, Object.fromEntries(numberFields.map(([key]) => [key, Number(values[key])])));
      setStatus('saved');
    } catch (reason) {
      setStatus('');
      setError(message(reason, 'The numbers could not be saved. Please try again.'));
    }
  }

  return (
    <section className="rd-panel" aria-labelledby="ct-numbers-title">
      <div><h2 id="ct-numbers-title">Numbers</h2><p className="ct-hint">The achievement counts on the homepage. The total adds up by itself.</p></div>
      {!values ? <p className="rd-empty">{error || 'Loading…'}</p> : <form className="ct-numbers" onSubmit={submit}>
        <div className="ct-total"><span>Total achievements</span><strong>{numberFields.reduce((sum, [key]) => sum + (Number(values[key]) || 0), 0)}</strong></div>
        {numberFields.map(([key, label]) => (
          <label className="ct-field" key={key}>
            <span>{label}</span>
            <input type="number" min="0" step="1" required inputMode="numeric" value={values[key]}
              onChange={(event) => { setStatus(''); setValues({ ...values, [key]: event.target.value }); }} />
          </label>
        ))}
        {error && <p className="rd-error" role="alert">{error}</p>}
        <div className="ct-numbers-actions">
          <button className="rd-button rd-button--primary" disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Save'}</button>
          <span role="status">{status === 'saved' && 'Saved. It will show on the website in about 15 seconds.'}</span>
        </div>
      </form>}
    </section>
  );
}

function source(url) {
  if (!url) return '';
  if (url.startsWith('/uploads/')) return (window.strapi?.backendURL || '').replace(/\/+$/, '') + url;
  return url.startsWith('/assets/') ? site + url : url;
}

function message(error, fallback) {
  if (error?.response?.status === 403) return 'Your role does not have permission to do this.';
  return error?.response?.data?.error?.message || fallback;
}

function Editor({ section, row, position, onClose, onSaved }) {
  const { post, put } = useFetchClient();
  const dialog = useRef(null);
  const [values, setValues] = useState(() => Object.fromEntries(section.fields.map(([key]) => [key, row?.[key] || ''])));
  const [file, setFile] = useState(null);
  const [localUrl, setLocalUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(event) {
    event.preventDefault();
    const link = values.linkUrl.trim();
    if (link && !/^(https?:\/\/|\/(?!\/))/i.test(link)) { setError('The link must start with https:// or /'); return; }
    if (!row && !file) { setError('Choose a photo first.'); return; }
    setSaving(true);
    setError('');
    try {
      const body = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
      if (file) {
        const form = new FormData();
        form.append('files', file);
        form.append('fileInfo', JSON.stringify({ name: file.name }));
        const { data } = await post('/upload', form);
        body.image = section.photoValue(data[0]);
      }
      if (!row) {
        body.position = position;
        if (section.publish) body.key = `highlight-${Date.now()}`;
      }
      const response = row ? await put(`${section.endpoint}/${row.documentId}`, body) : await post(section.endpoint, body);
      if (section.publish) await post(`${section.endpoint}/${response.data.data.documentId}/actions/publish`, {});
      onSaved();
    } catch (reason) {
      setError(message(reason, 'This could not be saved. Please try again.'));
      setSaving(false);
    }
  }

  const photo = file ? localUrl : source(row && section.preview(row));
  return (
    <dialog ref={dialog} className="ct-dialog" onClose={onClose} aria-labelledby="ct-dialog-title">
      <form onSubmit={submit}>
        <h2 id="ct-dialog-title">{row ? 'Edit' : 'Add'} {section.label.toLowerCase()}</h2>
        <label className={`ct-photo${section.wide ? ' ct-photo--wide' : ''}`}>
          {photo ? <img src={photo} alt="" /> : <span>Click to choose a photo</span>}
          {photo && <em>Change photo</em>}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files[0] || null)} />
        </label>
        {section.fields.map(([key, label, required]) => (
          <label className="ct-field" key={key}>
            <span>{label}</span>
            <input value={values[key]} required={required} onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
          </label>
        ))}
        {error && <p className="rd-error" role="alert">{error}</p>}
        <div className="ct-actions">
          <button type="button" className="rd-button" onClick={() => dialog.current.close()}>Cancel</button>
          <button className="rd-button rd-button--primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
}

export default function Contents() {
  const { get, post, put, del } = useFetchClient();
  const [sectionId, setSectionId] = useState(sections[0].id);
  const section = sections.find(({ id }) => id === sectionId);
  const endpoint = section?.endpoint;
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    if (!endpoint) return;
    try {
      const { data } = await get(endpoint, { params: { page: 1, pageSize: 100, sort: 'position:ASC' } });
      setRows(data.results.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id));
    } catch (reason) {
      setError(message(reason, 'This section could not be loaded.'));
    }
  }, [get, endpoint]);
  useEffect(() => { setRows(null); setError(''); setDeleting(null); load(); }, [load]);

  async function run(action, fallback) {
    setBusy(true);
    setError('');
    try { await action(); } catch (reason) { setError(message(reason, fallback)); }
    await load();
    setBusy(false);
  }

  function move(index, step) {
    const next = [...rows];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    run(async () => {
      for (const [position, row] of next.entries()) {
        if (row.position === position) continue;
        await put(`${section.endpoint}/${row.documentId}`, { position });
        if (section.publish) await post(`${section.endpoint}/${row.documentId}/actions/publish`, {});
      }
    }, 'The order could not be changed.');
  }

  return (
    <main className="rd-main" id="main-content" tabIndex={-1}>
      <h1>Contents</h1>
      <div className="ct-tabs" role="tablist" aria-label="Homepage sections">
        {[...sections, numbersTab].map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={id === sectionId} disabled={busy} onClick={() => { if (id !== sectionId) { setRows(null); setSectionId(id); } }}>{label}</button>
        ))}
      </div>
      {!section ? <Numbers /> : <section className="rd-panel" aria-labelledby="ct-title">
        <div className="rd-list-head">
          <div><h2 id="ct-title">{section.label}</h2><p className="ct-hint">{section.hint}</p></div>
          <button type="button" className="rd-button rd-button--primary" disabled={!rows || busy}
            onClick={() => setEditor({ row: null })}><Plus aria-hidden="true" />Add photo</button>
        </div>
        {error && <p className="rd-error" role="alert">{error}</p>}
        {!rows ? <p className="rd-empty">{error ? 'Nothing to show.' : 'Loading…'}</p>
          : !rows.length ? <p className="rd-empty">Nothing here yet. Add the first photo.</p>
          : <ul className={`ct-grid${section.wide ? ' ct-grid--wide' : ''}`}>
            {rows.map((row, index) => (
              <li key={row.documentId}>
                {section.preview(row) ? <img src={source(section.preview(row))} alt="" loading="lazy" /> : <span className="ct-missing">No photo</span>}
                <p>{section.title(row)}</p>
                {deleting === row.documentId ? <div className="ct-card-actions">
                  <button type="button" className="rd-button rd-button--primary" disabled={busy}
                    onClick={() => run(() => del(`${section.endpoint}/${row.documentId}`), 'This could not be deleted.').then(() => setDeleting(null))}>Delete</button>
                  <button type="button" className="rd-button" onClick={() => setDeleting(null)}>Keep</button>
                </div> : <div className="ct-card-actions">
                  <button type="button" className="rd-icon" aria-label="Move earlier" title="Move earlier" disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowLeft aria-hidden="true" /></button>
                  <button type="button" className="rd-icon" aria-label="Move later" title="Move later" disabled={busy || index === rows.length - 1} onClick={() => move(index, 1)}><ArrowRight aria-hidden="true" /></button>
                  <button type="button" className="rd-icon" aria-label={`Edit ${section.title(row)}`} title="Edit" disabled={busy} onClick={() => setEditor({ row })}><Pencil aria-hidden="true" /></button>
                  <button type="button" className="rd-icon" aria-label={`Delete ${section.title(row)}`} title="Delete" disabled={busy} onClick={() => setDeleting(row.documentId)}><Trash aria-hidden="true" /></button>
                </div>}
              </li>
            ))}
          </ul>}
      </section>}
      {editor && section && <Editor section={section} row={editor.row}
        position={rows.length ? Math.max(...rows.map((row) => row.position ?? 0)) + 1 : 0}
        onClose={() => setEditor(null)} onSaved={() => { setEditor(null); load(); }} />}
    </main>
  );
}
