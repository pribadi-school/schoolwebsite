import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import logo from './extensions/pribadi-logo-red.webp';

// Printed codes must open the public website, even when the dashboard runs locally.
const site = (import.meta.env.STRAPI_ADMIN_PUBLIC_SITE_URL || 'https://pribadidepok.sch.id').replace(/\/+$/, '');
const size = 1200;
// Where the emblem sits inside the full logo file.
const emblem = { x: 55, y: 105, width: 525, height: 528 };

async function draw(canvas, link) {
  await QRCode.toCanvas(canvas, link, {
    width: size, margin: 3, errorCorrectionLevel: 'H', color: { dark: '#17213f', light: '#ffffff' },
  });
  canvas.style.width = canvas.style.height = '';
  const image = new Image();
  image.src = logo;
  await image.decode();
  const context = canvas.getContext('2d');
  const plate = size * 0.27;
  const mark = size * 0.235;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect((size - plate) / 2, (size - plate) / 2, plate, plate, plate * 0.18);
  context.fill();
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, emblem.x, emblem.y, emblem.width, emblem.height, (size - mark) / 2, (size - mark) / 2, mark, mark);
}

export default function QrDialog({ source, onClose }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const [status, setStatus] = useState('loading');
  const [copied, setCopied] = useState('');
  const link = site + encodeURI(source);

  useEffect(() => {
    dialog.current.showModal();
    draw(canvas.current, link).then(() => setStatus('ready'), () => setStatus('error'));
  }, [link]);

  function download() {
    canvas.current.toBlob((blob) => {
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(blob);
      anchor.download = `qr-${source.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'link'}.png`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
    }, 'image/png');
  }

  return (
    <dialog ref={dialog} className="rd-qr" onClose={onClose} aria-labelledby="rd-qr-title">
      <h2 id="rd-qr-title">QR code</h2>
      <canvas ref={canvas} width={size} height={size} role="img" aria-label={`QR code for ${link}`} hidden={status !== 'ready'} />
      {status === 'loading' && <p>Making the QR code…</p>}
      {status === 'error' && <p role="alert">The QR code could not be made. Close this and try again.</p>}
      <p className="rd-qr-link">{link}</p>
      <div className="rd-qr-actions">
        <button type="button" className="rd-button rd-button--primary" onClick={download} disabled={status !== 'ready'}>Download PNG</button>
        <button type="button" className="rd-button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied('Link copied'), () => setCopied('Could not copy'))}>{copied || 'Copy link'}</button>
        <button type="button" className="rd-button" onClick={() => dialog.current.close()}>Close</button>
      </div>
    </dialog>
  );
}
