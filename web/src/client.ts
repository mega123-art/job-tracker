import { useCallback, useEffect, useState } from 'react';
import type { Job, Page, Status, Value } from '../../src/db.ts';

export type { Job, Page, Status, Value };

export const STATUS_LABELS: Record<Status, string> = {
  new: 'New', shortlisted: 'Shortlisted', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', hidden: 'Hidden',
};

export async function send<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => { throw new Error("Can't reach the job tracker. Start it with: npm start"); });
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || data === null) throw new Error(data?.error ?? `The request failed (${response.status}).`);
  return data;
}

/** Loads data, and loads it again when I come back to the window, because /find writes to the same database. */
export function useData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const reload = useCallback(() => {
    send<T>(path).then((d) => { setData(d); setError(undefined); }, (e: Error) => setError(e.message));
  }, [path]);
  useEffect(() => {
    reload();
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);
  return { data, setData, error, setError, reload };
}

/** pay_text becomes "Pay text". */
export const label = (key: string) => key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
export const show = (value: Value) => (Array.isArray(value) ? value.join(', ') : value === true ? 'Yes' : value === false ? 'No' : String(value));
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
