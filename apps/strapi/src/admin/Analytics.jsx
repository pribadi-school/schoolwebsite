import React, { useState } from 'react';
import './redirections.css';
import './analytics.css';

// Sample figures for the layout. Replace getReport() with Google Analytics, Search Console and PageSpeed data when connected.
function getReport(days) {
  const today = new Date();
  const daily = Array.from({ length: days }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (days - 1 - index));
    const weekend = [0, 6].includes(date.getDay()) ? 0.68 : 1;
    return { date, value: Math.round((410 + 90 * Math.sin(index / 3.1) + 55 * Math.sin(index / 1.3) + index * (60 / days)) * weekend) };
  });
  const visitors = daily.reduce((sum, day) => sum + day.value, 0);
  const share = (ratio) => Math.round(visitors * ratio);
  return {
    daily,
    stats: [
      ['Visitors', visitors, 8],
      ['Page views', share(3.1), 3],
      ['Clicks from Google', share(0.34), 12],
      ['Times seen on Google', share(7.7), -4],
    ],
    pages: [['Home', share(0.74)], ['Admission', share(0.33)], ['Achievements', share(0.23)], ['Senior High School', share(0.17)], ['About Us', share(0.12)]],
    searches: [['sekolah pribadi depok', share(0.11)], ['pribadi school', share(0.07)], ['sma internasional depok', share(0.04)], ['ppdb pribadi depok', share(0.03)], ['pribadi bilingual school', share(0.02)]],
    speed: [['Mobile', 74], ['Desktop', 96]],
  };
}

const number = new Intl.NumberFormat('en-US');
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const ranges = [[7, 'Last 7 days'], [28, 'Last 28 days'], [90, 'Last 90 days']];
const W = 1000;
const H = 220;

function Chart({ daily }) {
  const [active, setActive] = useState(null);
  const max = Math.ceil(Math.max(...daily.map((point) => point.value)) / 200) * 200;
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
  return (
    <section className="rd-panel">
      <h2>{title}</h2>
      <table className="an-table">
        <thead><tr><th scope="col">{unit[0]}</th><th scope="col">{unit[1]}</th></tr></thead>
        <tbody>{rows.map(([name, value]) => <tr key={name}><td>{name}</td><td>{number.format(value)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

const verdict = (score) => (score >= 90 ? ['good', 'Fast'] : score >= 50 ? ['fair', 'Could be faster'] : ['poor', 'Slow']);

export default function Analytics() {
  const [days, setDays] = useState(28);
  const report = getReport(days);
  return (
    <main className="rd-main" id="main-content" tabIndex={-1}>
      <div className="an-head">
        <h1>Analytics</h1>
        <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Date range">
          {ranges.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <p className="an-sample" role="note"><strong>These are sample numbers.</strong> Your real visitor numbers will show here once Google is connected.</p>
      <div className="an-stats">
        {report.stats.map(([label, value, change]) => (
          <div className="an-stat" key={label}>
            <span>{label}</span>
            <strong>{number.format(value)}</strong>
            <small data-direction={change < 0 ? 'down' : 'up'}>{change < 0 ? '▼' : '▲'} {Math.abs(change)}% {change < 0 ? 'less' : 'more'} than before</small>
          </div>
        ))}
      </div>
      <section className="rd-panel">
        <h2>Visitors per day</h2>
        <Chart key={days} daily={report.daily} />
        <details className="an-details">
          <summary>See as a table</summary>
          <div className="an-scroll"><table className="an-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Visitors</th></tr></thead>
            <tbody>{report.daily.map((point) => <tr key={point.date.toISOString()}><td>{day.format(point.date)}</td><td>{number.format(point.value)}</td></tr>)}</tbody>
          </table></div>
        </details>
      </section>
      <div className="an-two">
        <Ranking title="Most visited pages" unit={['Page', 'Views']} rows={report.pages} />
        <Ranking title="What people search on Google" unit={['Search', 'Clicks']} rows={report.searches} />
      </div>
      <section className="rd-panel">
        <h2>Website speed</h2>
        <div className="an-speed">
          {report.speed.map(([device, score]) => {
            const [tone, label] = verdict(score);
            return (
              <div key={device}>
                <span className="an-ring" data-tone={tone} style={{ '--score': score }}><b>{score}</b></span>
                <p><strong>{device}</strong><small>{label}</small></p>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
