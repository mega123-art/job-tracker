import { useState } from 'react';
import { day, send, useData, type Page } from './client.ts';

export function PagesList() {
  const { data: pages, setData, error, setError, reload } = useData<Page[]>('/pages');
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const change = async (method: string, body: object) => {
    try { setData(await send<Page[]>('/pages', method, body)); setError(undefined); return true; } catch (e) { setError((e as Error).message); return false; }
  };
  return (
    <div className="pages">
      <h1>Pages</h1>
      <p className="muted">/find opens the relevant ones each time you search.</p>
      <form onSubmit={async (e) => { e.preventDefault(); if (await change('POST', { url, label: name })) { setUrl(''); setName(''); } }}>
        <label>Link<input type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <label>Label<input placeholder="Optional" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="primary">Add page</button>
      </form>
      {error && <p role="alert" className="error">{error} <button type="button" className="link" onClick={reload}>Try again</button></p>}
      {!pages ? !error && <p role="status">Loading pages…</p> : pages.length === 0 ? <p>No pages yet. Add one above.</p> : (
        <ul>
          {pages.map((p) => (
            <li key={p.url}>
              <div>
                <a href={p.url} target="_blank" rel="noreferrer">{p.label ?? p.url}</a>
                <small>{p.label && <span className="address">{p.url}</span>}{p.last_checked ? `Checked ${day(p.last_checked)}` : 'Not checked yet'}</small>
              </div>
              <button type="button" aria-label={`Remove ${p.label ?? p.url}`} onClick={() => void change('DELETE', { url: p.url })}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
