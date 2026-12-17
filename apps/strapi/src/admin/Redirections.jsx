import React, { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import { ArrowRight, Pencil, Plus, Search, Trash } from '@strapi/icons';
import QrDialog from './QrDialog';
import './redirections.css';

const endpoint = '/content-manager/collection-types/api::redirect.redirect';
const perPage = 10;
const empty = { source: '', target: '', code: 302 };

function message(error, fallback) {
  if (error?.response?.status === 403) return 'Your role does not have permission to do this.';
  const text = error?.response?.data?.error?.message || error?.message;
  if (/unique/i.test(text || '')) return 'A redirection for this source URL already exists.';
  return text || fallback;
}

export default function Redirections() {
  const { get, post, put, del } = useFetchClient();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [qr, setQr] = useState(null);
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    try {
      const all = [];
      let page = 1;
      let pages = 1;
      do {
        const { data } = await get(endpoint, { params: { page, pageSize: 100, sort: 'updatedAt:DESC' } });
        all.push(...data.results);
        pages = data.pagination.pageCount;
        page += 1;
      } while (page <= pages);
      // Newest first by creation, so editing or switching a rule leaves it where it is.
      setRows(all.sort((a, b) => b.id - a.id));
    } catch (reason) {
      setError(message(reason, 'Redirections could not be loaded.'));
    }
  }, [get]);
  useEffect(() => { load(); }, [load]);

  async function run(action, fallback) {
    setSaving(true);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (reason) {
      setError(message(reason, fallback));
      return false;
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    setEditing(null);
    setForm(empty);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const body = { source: form.source.trim(), target: form.target.trim(), code: Number(form.code) };
    const saved = await run(() => (editing
      ? put(`${endpoint}/${editing}`, body)
      : post(endpoint, { ...body, enabled: true })), 'The redirection could not be saved.');
    if (saved) {
      if (!editing) { setQuery(''); setPage(1); }
      reset();
    }
  }

  const field = (name) => (event) => setForm({ ...form, [name]: event.target.value });
  const term = query.trim().toLowerCase();
  const visible = rows?.filter((row) => !term || `${row.source} ${row.target}`.toLowerCase().includes(term));

  const pages = Math.max(1, Math.ceil((visible?.length || 0) / perPage));
  const current = Math.min(page, pages);
  const shown = visible?.slice((current - 1) * perPage, current * perPage);

  return (
    <main className="rd-main" id="main-content" tabIndex={-1}>
      <h1>Redirections</h1>
      <section className="rd-panel" aria-labelledby="rd-form-title">
        <h2 id="rd-form-title">{editing ? 'Edit redirection' : 'Add new redirection'}</h2>
        <form className="rd-form" onSubmit={submit}>
          <label>
            <span>Source URL</span>
            <input value={form.source} onChange={field('source')} placeholder="/ppdb" required />
          </label>
          <label>
            <span>Target URL</span>
            <input value={form.target} onChange={field('target')} placeholder="https://forms.gle/… or /admissions/" required />
          </label>
          <div className="rd-form-actions">
            <button className="rd-button rd-button--primary" disabled={saving}>
              {!editing && <Plus aria-hidden="true" />}{editing ? 'Save changes' : 'Add redirection'}
            </button>
            {editing && <button type="button" className="rd-button" onClick={reset}>Cancel</button>}
          </div>
        </form>
        {error && <p className="rd-error" role="alert">{error}</p>}
      </section>

      <section className="rd-panel" aria-labelledby="rd-list-title">
        <div className="rd-list-head">
          <h2 id="rd-list-title">All redirections</h2>
          <label className="rd-search">
            <Search aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search URLs" aria-label="Search redirections" />
          </label>
        </div>
        {!visible ? <p className="rd-empty">{error ? 'Nothing to show.' : 'Loading…'}</p>
          : !visible.length ? <p className="rd-empty">{term ? 'No redirections match your search.' : 'No redirections yet. Add your first one above.'}</p>
          : <ul className="rd-list">
            {shown.map((row) => (
              <li key={row.documentId} data-disabled={!row.enabled}>
                <button type="button" role="switch" className="rd-switch" aria-checked={row.enabled} aria-label={`Enable ${row.source}`} disabled={saving}
                  onClick={() => run(() => put(`${endpoint}/${row.documentId}`, { enabled: !row.enabled }), 'The status could not be changed.')}><i /></button>
                <span className="rd-urls">
                  <strong>{row.source}</strong>
                  <span><ArrowRight aria-hidden="true" />{row.target}</span>
                </span>
                {deleting === row.documentId ? <span className="rd-row-actions">
                  <button type="button" className="rd-button rd-button--primary" disabled={saving}
                    onClick={async () => {
                      if (await run(() => del(`${endpoint}/${row.documentId}`), 'The redirection could not be deleted.')) {
                        if (editing === row.documentId) reset();
                        setDeleting(null);
                      }
                    }}>Delete</button>
                  <button type="button" className="rd-button" onClick={() => setDeleting(null)}>Keep</button>
                </span> : <span className="rd-row-actions">
                  <button type="button" className="rd-icon rd-icon--text" aria-label={`QR code for ${row.source}`} title="QR code" onClick={() => setQr(row.source)}>QR</button>
                  <button type="button" className="rd-icon" aria-label={`Edit ${row.source}`} title="Edit"
                    onClick={() => {
                      setEditing(row.documentId);
                      setForm({ source: row.source, target: row.target, code: row.code });
                      setError('');
                      document.getElementById('rd-form-title')?.scrollIntoView({ block: 'center' });
                    }}><Pencil aria-hidden="true" /></button>
                  <button type="button" className="rd-icon" aria-label={`Delete ${row.source}`} title="Delete" onClick={() => setDeleting(row.documentId)}><Trash aria-hidden="true" /></button>
                </span>}
              </li>
            ))}
          </ul>}
        {visible?.length > perPage && <nav className="rd-pages" aria-label="Redirection pages">
          <span>{(current - 1) * perPage + 1}–{Math.min(current * perPage, visible.length)} of {visible.length}</span>
          <div>
            <button type="button" className="rd-button" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <span>Page {current} of {pages}</span>
            <button type="button" className="rd-button" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        </nav>}
      </section>
      {qr && <QrDialog source={qr} onClose={() => setQr(null)} />}
    </main>
  );
}
