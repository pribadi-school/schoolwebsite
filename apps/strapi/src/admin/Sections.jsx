import React, { useEffect, useRef, useState } from 'react';

export const blockTypes = [
  ['text', 'Text', 'Announcements and explanations', { en: { title: 'New heading', body: 'Write your text here.' } }],
  ['photo', 'Photo + text', 'A program or a facility', { side: 'left', en: { title: 'New heading', body: 'Write about this photo.' } }],
  ['gallery', 'Photo gallery', 'Events and activities', { en: { title: 'Gallery' } }],
  ['button', 'Banner with button', 'Register now, join us', { bg: 'dark', link: '/daftar/', en: { title: 'Join Pribadi School', button: 'Register now' } }],
];

export const typeName = (type) => (blockTypes.find(([id]) => id === type) || [])[1] || 'Section';

export function newBlock(type) {
  const preset = blockTypes.find(([id]) => id === type)[3];
  return { type, bg: 'white', images: [], link: '', id: {}, ...JSON.parse(JSON.stringify(preset)) };
}

export function Picker({ onPick, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} className="pg-picker" onClose={onClose} aria-labelledby="pg-picker-title">
      <h2 id="pg-picker-title">What do you want to add?</h2>
      <div className="pg-picker-grid">
        {blockTypes.map(([type, name, hint]) => (
          <button key={type} type="button" onClick={() => onPick(type)}>
            <span className={`pg-art pg-art--${type}`} aria-hidden="true"><i /><i /><i /></span>
            <strong>{name}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <button type="button" className="rd-button" onClick={() => dialog.current.close()}>Cancel</button>
    </dialog>
  );
}

export function SectionList({ order, labels, blocks, hidden, selected, onSelect, onMove, onHide, onAdd }) {
  const [dragged, setDragged] = useState(null);
  const [over, setOver] = useState(null);
  return (
    <div className="pg-sections">
      <h2>Sections on this page</h2>
      <p>Drag to change the order.</p>
      <ol>
        {order.map((id) => (
          <li key={id} draggable data-over={over === id} data-selected={selected === id} data-hidden={hidden.includes(id)}
            onDragStart={(event) => { setDragged(id); event.dataTransfer.setData('text/plain', id); }}
            onDragOver={(event) => { event.preventDefault(); setOver(id); }}
            onDragEnd={() => { setDragged(null); setOver(null); }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged && dragged !== id) onMove(dragged, id, order.indexOf(dragged) < order.indexOf(id));
              setDragged(null);
              setOver(null);
            }}>
            <span aria-hidden="true">⠿</span>
            <button type="button" className="pg-section-name" onClick={() => onSelect(id)}>
              {blocks[id] ? <><b>{typeName(blocks[id].type)}</b> {blocks[id].en?.title}</> : labels[id]}
            </button>
            <button type="button" className="pg-eye" aria-pressed={hidden.includes(id)} onClick={() => onHide(id)}>{hidden.includes(id) ? 'Show' : 'Hide'}</button>
          </li>
        ))}
      </ol>
      <button type="button" className="rd-button rd-button--primary" onClick={onAdd}>+ Add section</button>
    </div>
  );
}

export function BlockForm({ block, locale, busy, photoUrl, onChange, onUpload, onBack, onDuplicate, onDelete }) {
  const words = block[locale] || {};
  const english = block.en || {};
  const setWords = (key, value) => onChange({ ...block, [locale]: { ...words, [key]: value } });
  const field = (key, label, long) => (
    <label key={key}>
      <span>{label}</span>
      {long ? <textarea rows={6} value={words[key] || ''} placeholder={locale === 'id' ? english[key] : ''} onChange={(event) => setWords(key, event.target.value)} />
        : <input value={words[key] || ''} placeholder={locale === 'id' ? english[key] : ''} onChange={(event) => setWords(key, event.target.value)} />}
    </label>
  );
  const many = block.type === 'gallery';
  const withPhotos = many || block.type === 'photo';
  return (
    <div className="pg-block">
      <button type="button" className="pg-back" onClick={onBack}>← All sections</button>
      <h2>{typeName(block.type)}</h2>
      {locale === 'id' && <p className="pg-note">Indonesian. Boxes left empty show the English text.</p>}
      {field('title', 'Heading')}
      {field('body', 'Text', true)}
      {!many && field('button', 'Button label (optional)')}
      {!many && <label><span>Button goes to</span><input value={block.link || ''} placeholder="/daftar/ or https://…" onChange={(event) => onChange({ ...block, link: event.target.value.trim() })} /></label>}
      {withPhotos && <div className="pg-photos">
        {(block.images || []).map((image, index) => (
          <figure key={image}>
            <img src={photoUrl(image)} alt="" />
            <button type="button" onClick={() => onChange({ ...block, images: block.images.filter((_, other) => other !== index) })}>Remove</button>
          </figure>
        ))}
        <label className="rd-button pg-upload">
          {busy ? 'Uploading…' : many ? '+ Add photos' : block.images?.length ? 'Change photo' : '+ Add photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple={many} disabled={busy}
            onChange={(event) => { onUpload([...event.target.files]); event.target.value = ''; }} />
        </label>
      </div>}
      {block.type === 'photo' && <Choice label="Photo on the" value={block.side || 'left'} options={[['left', 'Left'], ['right', 'Right']]} onChange={(side) => onChange({ ...block, side })} />}
      <Choice label="Background" value={block.bg || 'white'} options={[['white', 'White'], ['light', 'Light blue'], ['dark', 'Dark blue']]} onChange={(bg) => onChange({ ...block, bg })} />
      <div className="pg-block-actions">
        <button type="button" className="rd-button" onClick={onDuplicate}>Duplicate</button>
        <button type="button" className="rd-button" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}

function Choice({ label, value, options, onChange }) {
  return (
    <div className="pg-choice">
      <span>{label}</span>
      <div role="group" aria-label={label}>
        {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>{name}</button>)}
      </div>
    </div>
  );
}
