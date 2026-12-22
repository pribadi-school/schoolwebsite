import React, { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import './redirections.css';
import './analytics.css';
import './contents.css';
import SearchSection from './SearchSection';

const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const ranges = [[7, 'Last 7 days'], [28, 'Last 28 days'], [90, 'Last 90 days']];
const W = 1000;
const H = 220;
const tabs = [['visitors', 'Analytics'], ['search', 'Search Console']];
const pageNames = {
  '/': 'Home', '/about-us/': 'About Us', '/daftar/': 'Admission', '/elementary/': 'Elementary',
  '/junior-high-school/': 'Junior High School', '/senior-high-school/': 'Senior High School',
  '/programs/character-building/': 'Character Building', '/programs/career_planning/': 'Career Planning',
  '/digital-classroom-2/': 'Digital Classroom', '/prestasi/': 'Achievements', '/parents-club/': 'Parents Club', '/careers/': 'Careers',
};

function Chart({ daily }) {
  const [active, setActive] = useState(null);
  const peak = Math.max(4, ...daily.map((point) => point.value));
  const step = 10 ** Math.floor(Math.log10(peak));
  const max = Math.ceil(peak / step) * step;
  const x = (index) => (index / (daily.length - 1)) * 100;
  const y = (value) => 100 - (value / max) * 100;
  const line = daily.map((point, index) => `${index ? 'L' : 'M'}${(x(index) / 100) * W},${(y(point.value) / 100) * H}`).join('');
  function pick(event) {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(Math.min(daily.length - 1, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * (daily.length - 1)))));
  }
  const point = active === null ? null : daily[active];
  return (
    <figure className="an-chart">
      <div className="an-y" aria-hidden="true">{[max, max / 2, 0].map((tick) => <span key={tick}>{number.format(tick)}</span>)}</div>
      <div className="an-plot" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Visitors per day">
          {[0, H / 2, H].map((grid) => <line key={grid} className="an-grid-line" x1="0" x2={W} y1={grid} y2={grid} vectorEffect="non-scaling-stroke" />)}
          <path className="an-area" d={`${line}L${W},${H}L0,${H}Z`} />
          <path className="an-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {point && <>
          <i className="an-cross" style={{ left: `${x(active)}%` }} />
          <i className="an-dot" style={{ left: `${x(active)}%`, top: `${y(point.value)}%` }} />
          <div className="an-tip" style={{ left: `${x(active)}%`, transform: `translateX(-${x(active)}%)` }}>
            <strong>{number.format(point.value)}</strong> visitors<small>{day.format(point.date)}</small>
          </div>
        </>}
      </div>
      <div className="an-x" aria-hidden="true">
        {[0, Math.floor((daily.length - 1) / 2), daily.length - 1].map((index) => <span key={index}>{day.format(daily[index].date)}</span>)}
      </div>
    </figure>
  );
}

function Ranking({ title, unit, rows }) {
  const most = Math.max(1, ...rows.map(([, value]) => value));
  return (
    <section className="rd-panel">
      <h2>{title}</h2>
      {rows.length ? <table className="an-table">
        <thead><tr><th scope="col">{unit[0]}</th><th scope="col">{unit[1]}</th></tr></thead>
        <tbody>{rows.map(([name, value]) => <tr key={name}><td><span className="an-share" style={{ width: `${(value / most) * 100}%` }} />{name}</td><td>{number.format(value)}</td></tr>)}</tbody>
      </table> : <p className="an-hint">Nothing yet.</p>}
    </section>
  );
}

function Stat({ label, value, now, before, hint }) {
  const change = before ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className="an-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {change === null ? <em>{hint}</em> : <small data-direction={change < 0 ? 'down' : 'up'}>{change < 0 ? '▼' : '▲'} {Math.abs(change)}% {change < 0 ? 'less' : 'more'} than before</small>}
    </div>
  );
}

export default function Analytics() {
  const { get } = useFetchClient();
  const [days, setDays] = useState(28);
  const [tab, setTab] = useState('visitors');
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await get('/api/analytics-report', { params: { days } });
      setReport({ ...data, days });
      setError('');
    } catch {
      setError('The visitor numbers could not be loaded.');
    }
  }, [get, days]);
  // Refresh by itself, so "on the site now" stays current.
  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const totals = report?.totals;
  return (
    <main className="rd-main" id="main-content" tabIndex={-1}>
      <div className="an-head">
        <h1>Analytics</h1>
        <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Date range">
          {ranges.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="ct-tabs" role="tablist" aria-label="Analytics sections">
        {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={id === tab} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === 'search' ? <SearchSection days={days} /> : <>
      {error && <p className="an-sample" role="alert">{error} <button type="button" className="rd-button" onClick={load}>Try again</button></p>}
      {!report ? !error && <p className="an-hint">Loading…</p> : <>
        <p className="an-hint" role="note">{report.since ? `Counting since ${day.format(new Date(`${report.since}T00:00:00`))}. Each person is counted once per day.` : 'No visits recorded yet. They will appear here as people open the website.'}</p>
        <div className="an-stats">
          <Stat label="Visitors" value={number.format(totals.visitors)} now={totals.visitors} before={report.previous?.visitors} hint={ranges.find(([value]) => value === report.days)[1]} />
          <Stat label="Page views" value={number.format(totals.views)} now={totals.views} before={report.previous?.views} hint="Pages opened" />
          <Stat label="Pages per visitor" value={totals.visitors ? (totals.views / totals.visitors).toFixed(1) : '0'} hint="How much they explore" />
          <Stat label="On the site now" value={number.format(report.live)} hint="Seen in the last 30 minutes" />
        </div>
        <section className="rd-panel">
          <h2>Visitors per day</h2>
          <Chart key={report.days} daily={report.daily.map((row) => ({ date: new Date(`${row.date}T00:00:00`), value: row.visitors }))} />
          <details className="an-details">
            <summary>See as a table</summary>
            <div className="an-scroll"><table className="an-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Visitors</th></tr></thead>
              <tbody>{report.daily.map((row) => <tr key={row.date}><td>{day.format(new Date(`${row.date}T00:00:00`))}</td><td>{number.format(row.visitors)}</td></tr>)}</tbody>
            </table></div>
          </details>
        </section>
        <div className="an-two">
          <Ranking title="Most visited pages" unit={['Page', 'Views']} rows={report.pages.map(([path, views]) => [pageNames[path] || path, views])} />
          <Ranking title="Where visitors come from" unit={['Source', 'Visitors']} rows={report.sources.map(([name, count]) => [name === 'Direct' ? 'Typed the address or a saved link' : name, count])} />
        </div>
        <Ranking title="Phone or computer" unit={['Device', 'Visitors']} rows={report.devices} />
      </>}
      </>}
    </main>
  );
}
