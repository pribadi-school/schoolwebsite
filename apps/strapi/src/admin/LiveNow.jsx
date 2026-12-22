import React, { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import { duration, number, pageName, sourceName } from './analyticsShared';

const ago = (seconds) => (seconds < 60 ? 'just now' : `${Math.floor(seconds / 60)} min ago`);

export default function LiveNow() {
  const { get } = useFetchClient();
  const [live, setLive] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await get('/api/analytics-live');
      setLive(data);
      setError(false);
    } catch {
      setError(true);
    }
  }, [get]);
  // Ask again every five seconds, but not while this window is out of sight.
  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const most = Math.max(1, ...(live?.perMinute || []));
  return (
    <section className="rd-panel an-live">
      <h2><i className="an-pulse" data-off={error || !live?.now ? '' : undefined} aria-hidden="true" />Right now</h2>
      {error && <p className="an-sample" role="alert">The live view lost its connection. Trying again.</p>}
      {!live ? !error && <p className="an-hint">Loading…</p> : <>
        <div className="an-live-top">
          <p className="an-live-count"><strong>{number.format(live.now)}</strong><span>{live.now === 1 ? 'person' : 'people'} on the website</span></p>
          <figure className="an-live-bars">
            <div role="img" aria-label="Pages opened each minute, last 30 minutes">
              {live.perMinute.map((value, index) => <span key={index} title={`${value} ${value === 1 ? 'page' : 'pages'}, ${29 - index ? `${29 - index} min ago` : 'this minute'}`}><i style={{ height: `${(value / most) * 100}%` }} /></span>)}
            </div>
            <figcaption><span>30 min ago</span><span>Pages opened each minute</span><span>Now</span></figcaption>
          </figure>
        </div>
        {live.people.length ? <div className="an-wide"><table className="an-table an-columns an-people">
          <thead><tr><th scope="col">Reading now</th><th scope="col">Came from</th><th scope="col">Place</th><th scope="col">Using</th><th scope="col">Pages</th><th scope="col">On the site</th></tr></thead>
          <tbody>{live.people.map((person, index) => <tr key={index}>
            <td>{pageName(person.path)}</td>
            <td>{sourceName(person.from)}</td>
            <td>{[person.city, person.country].filter(Boolean).join(', ') || 'Unknown'}</td>
            <td>{[person.device, person.browser].filter(Boolean).join(', ')}</td>
            <td>{number.format(person.pages)}</td>
            <td>{duration(person.seconds)}</td>
          </tr>)}</tbody>
        </table></div> : <p className="an-hint">Nobody is on the website at this moment.</p>}
        {live.taps.length > 0 && <ul className="an-taps">{live.taps.map((tap, index) => <li key={index}><strong>{tap.kind}</strong> on {pageName(tap.path)}<small>{ago(tap.ago)}</small></li>)}</ul>}
      </>}
    </section>
  );
}
