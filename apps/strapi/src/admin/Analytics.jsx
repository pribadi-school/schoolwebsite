import React, { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import './redirections.css';
import './analytics.css';
import './contents.css';
import SearchSection from './SearchSection';
import LiveNow from './LiveNow';
import { duration, number, pageName, sourceName } from './analyticsShared';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const ranges = [[7, 'Last 7 days'], [28, 'Last 28 days'], [90, 'Last 90 days']];
const W = 1000;
const H = 220;
const tabs = [['visitors', 'Analytics'], ['search', 'Search Console']];
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;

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

// The first column is the name, the second is what the bar shows.
function Ranking({ title, note, columns, rows }) {
  const most = Math.max(1, ...rows.map((row) => row[1]));
  return (
    <section className="rd-panel">
      <h2>{title}</h2>
      {note && <p className="an-hint">{note}</p>}
      {rows.length ? <div className="an-wide"><table className="an-table an-columns">
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map(([name, value, ...more]) => <tr key={name}>
          <td><span className="an-share" style={{ width: `${(value / most) * 100}%` }} />{name}</td>
          <td>{number.format(value)}</td>
          {more.map((cell, index) => <td key={index}>{typeof cell === 'number' ? number.format(cell) : cell}</td>)}
        </tr>)}</tbody>
      </table></div> : <p className="an-hint">Nothing yet.</p>}
    </section>
  );
}

function Actions({ report }) {
  const { funnel } = report;
  const steps = [['Visited the website', funnel.visitors], ['Opened the Admission page', funnel.admission], ['Contacted the school or opened a form', funnel.contacted]];
  return (
    <>
      <section className="rd-panel">
        <h2>From visit to contact</h2>
        <p className="an-hint">How many visitors got closer to joining. Contact means a tap on WhatsApp, phone, email or an online form.</p>
        <ol className="an-funnel">{steps.map(([label, value]) => {
          const share = funnel.visitors ? Math.min(100, (value / funnel.visitors) * 100) : 0;
          return <li key={label}><span>{label}</span><b><i style={{ width: `${share}%` }} /></b><strong>{number.format(value)}<small>{Math.round(share)}%</small></strong></li>;
        })}</ol>
      </section>
      <div className="an-two">
        <Ranking title="What visitors tapped" columns={['Action', 'People', 'Taps']} rows={report.actions} />
        <Ranking title="Where contacts came from" note="How people who got in touch first reached the website." columns={['Source', 'People']} rows={report.actionSources.map(([name, count]) => [sourceName(name), count])} />
      </div>
    </>
  );
}

function Hours({ hours }) {
  const most = Math.max(1, ...hours);
  const busiest = hours.indexOf(Math.max(...hours));
  return (
    <section className="rd-panel">
      <h2>Busiest hours</h2>
      <p className="an-hint">{hours[busiest] ? `Most pages are opened around ${clock(busiest)}, Jakarta time. A good moment to post news.` : 'Nothing yet.'}</p>
      <figure className="an-hours">
        <div role="img" aria-label="Pages opened by hour of the day">
          {hours.map((value, hour) => <span key={hour} title={`${clock(hour)}: ${number.format(value)} pages`}><i style={{ height: `${(value / most) * 100}%` }} /></span>)}
        </div>
        <figcaption><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></figcaption>
      </figure>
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
  // Refresh by itself once a minute. The live panel has its own, faster clock.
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
        <LiveNow />
        {error && <p className="an-sample" role="alert">{error} <button type="button" className="rd-button" onClick={load}>Try again</button></p>}
        {!report ? !error && <p className="an-hint">Loading…</p> : <>
          <p className="an-hint" role="note">{report.since ? `Counting since ${day.format(new Date(`${report.since}T00:00:00`))}. Each person is counted once per day.` : 'No visits recorded yet. They will appear here as people open the website.'}</p>
          <div className="an-stats">
            <Stat label="Visitors" value={number.format(totals.visitors)} now={totals.visitors} before={report.previous?.visitors} hint={ranges.find(([value]) => value === report.days)[1]} />
            <Stat label="Page views" value={number.format(totals.views)} now={totals.views} before={report.previous?.views} hint="Pages opened" />
            <Stat label="Pages per visitor" value={totals.visitors ? (totals.views / totals.visitors).toFixed(1) : '0'} hint="How much they explore" />
            <Stat label="Time on a page" value={duration(totals.seconds)} hint="Average, while on screen" />
          </div>
          <Actions report={report} />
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
          <Hours hours={report.hours} />
          <div className="an-two">
            <Ranking title="Where visitors come from" columns={['Source', 'Visitors']} rows={report.sources.map(([name, count]) => [sourceName(name), count])} />
            <Ranking title="First page they see" columns={['Page', 'Arrivals']} rows={report.entries.map(([path, count]) => [pageName(path), count])} />
          </div>
          <Ranking title="Most visited pages" columns={['Page', 'Views', 'Time on page']} rows={report.pages.map(([path, views, seconds]) => [pageName(path), views, duration(seconds)])} />
          <div className="an-two">
            <Ranking title="Cities" note="Approximate, especially on mobile data." columns={['City', 'Visitors']} rows={report.cities} />
            <Ranking title="Countries" columns={['Country', 'Visitors']} rows={report.countries} />
          </div>
          <div className="an-two">
            <Ranking title="Phone or computer" columns={['Device', 'Visitors']} rows={report.devices} />
            <Ranking title="Browser or app" columns={['Browser', 'Visitors']} rows={report.browsers} />
          </div>
          <div className="an-two">
            <Ranking title="Phone or computer system" columns={['System', 'Visitors']} rows={report.systems} />
            <Ranking title="Website language" columns={['Language', 'Visitors']} rows={report.languages} />
          </div>
          {report.campaigns.length > 0 && <Ranking title="Campaigns" note="Visits from links with a campaign name in them." columns={['Campaign', 'Visitors']} rows={report.campaigns} />}
          <p className="an-hint">City data: <a href="https://db-ip.com" target="_blank" rel="noreferrer">IP Geolocation by DB-IP</a>.</p>
        </>}
      </>}
    </main>
  );
}
