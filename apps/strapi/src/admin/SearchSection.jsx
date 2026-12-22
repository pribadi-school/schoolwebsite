import React, { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';

const number = new Intl.NumberFormat('en-US');

function pageName(address) {
  try {
    const url = new URL(address);
    const path = decodeURIComponent(url.pathname);
    const main = url.hostname.replace(/^www\./, '') === 'pribadidepok.sch.id';
    if (main) return path === '/' ? 'Home' : path;
    return url.hostname + (path === '/' ? '' : path);
  } catch {
    return address;
  }
}

function Stat({ label, value, hint, change, good }) {
  return (
    <div className="an-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {change ? <small data-direction={good ? 'up' : 'down'}>{change}</small> : <em>{hint}</em>}
    </div>
  );
}

function compare(now, before) {
  if (!before) return {};
  const change = Math.round(((now - before) / before) * 100);
  return { good: change >= 0, change: `${change < 0 ? '▼' : '▲'} ${Math.abs(change)}% ${change < 0 ? 'less' : 'more'} than before` };
}

function Table({ title, first, rows, name }) {
  return (
    <section className="rd-panel">
      <h2>{title}</h2>
      <div className="an-wide"><table className="an-table an-search">
        <thead><tr><th scope="col">{first}</th><th scope="col">Times shown</th><th scope="col">Clicks</th><th scope="col">Position</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.name}><td>{name(row.name)}</td><td>{number.format(row.shown)}</td><td>{number.format(row.clicks)}</td><td>{row.position.toFixed(1)}</td></tr>)}</tbody>
      </table></div>
    </section>
  );
}

export default function SearchSection({ days }) {
  const { get } = useFetchClient();
  const [report, setReport] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setReport(null);
    setError(false);
    try {
      const { data } = await get('/api/analytics-search', { params: { days } });
      setReport(data);
    } catch {
      setError(true);
    }
  }, [get, days]);
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="an-sample" role="alert">Google search numbers could not be loaded. <button type="button" className="rd-button" onClick={load}>Try again</button></p>;
  if (!report) return <p className="an-hint">Asking Google…</p>;
  if (!report.connected) return <p className="an-hint">Google Search Console is not connected on this server.</p>;
  if (!report.totals) return <p className="an-hint">Google has no search numbers for this period yet.</p>;

  const { totals, previous } = report;
  const moved = previous ? previous.position - totals.position : 0;
  return (
    <>
      <p className="an-hint">What people type into Google when your school appears. Google’s numbers run about two days behind, and include your subdomains.</p>
      <div className="an-stats">
        <Stat label="Times shown in Google" value={number.format(totals.shown)} hint="Your school appeared in results" {...compare(totals.shown, previous?.shown)} />
        <Stat label="Clicks from Google" value={number.format(totals.clicks)} hint="People who opened your site" {...compare(totals.clicks, previous?.clicks)} />
        <Stat label="Clicked when shown" value={`${totals.shown ? ((totals.clicks / totals.shown) * 100).toFixed(1) : 0}%`} hint="Out of every time you appeared" />
        <Stat label="Average position" value={totals.position.toFixed(1)} hint="1 is the top of the results" good={moved > 0} change={Math.abs(moved) >= 0.1 ? `${moved > 0 ? '▲ Higher' : '▼ Lower'} by ${Math.abs(moved).toFixed(1)}` : ''} />
      </div>
      <Table title="What people searched" first="Search words" rows={report.queries} name={(value) => value} />
      <Table title="Pages shown in Google" first="Page" rows={report.pages} name={pageName} />
    </>
  );
}
