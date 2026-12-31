import { useEffect, useRef, useState } from 'react';
import { label, show, type Job, type Status } from './client.ts';
import { StatusSelect } from './JobsTable.tsx';

export function Details({ job, onClose, onStatus, onNotes }: {
  job: Job; onClose: () => void; onStatus: (id: number, status: Status) => void; onNotes: (id: number, notes: string) => Promise<boolean>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [notes, setNotes] = useState(job.notes ?? '');
  const [saved, setSaved] = useState(false);
  useEffect(() => heading.current?.focus(), []);

  const save = async () => {
    if (notes.trim() !== (job.notes ?? '')) setSaved(await onNotes(job.id, notes));
  };
  const close = async () => { await save(); onClose(); };

  return (
    <aside className="details" aria-label="Job details" onKeyDown={(e) => { if (e.key === 'Escape') void close(); }}>
      <button type="button" className="close" onClick={() => void close()}>Close</button>
      <h2 ref={heading} tabIndex={-1}>{job.title}</h2>
      <p>{[job.company, job.location].filter(Boolean).join(' · ')}{!job.is_open && <span className="badge">Closed</span>}</p>
      <StatusSelect job={job} onChange={onStatus} />

      <h3>Links</h3>
      <ul>{job.urls.map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\/(www\.)?/, '')}</a></li>)}</ul>

      <h3><label htmlFor="notes">Notes</label></h3>
      <textarea id="notes" rows={4} value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} onBlur={() => void save()} />
      <small role="status">{saved ? 'Saved' : 'Saved when you leave the box'}</small>

      {Object.keys(job.attributes).length > 0 && (
        <>
          <h3>Details</h3>
          <dl>{Object.entries(job.attributes).map(([key, value]) => <div key={key}><dt>{label(key)}</dt><dd>{show(value)}</dd></div>)}</dl>
        </>
      )}
      <h3>Description</h3>
      {job.description ? <p className="description">{job.description}</p> : <p className="muted">No description was saved.</p>}
    </aside>
  );
}
