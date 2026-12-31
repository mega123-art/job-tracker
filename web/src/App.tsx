import { useCallback, useMemo, useState } from 'react';
import { AutoFilters, findFields, isActive, meets, type Choices } from './AutoFilters.tsx';
import { send, show, STATUS_LABELS, useData, type Job, type Status } from './client.ts';
import { Details } from './Details.tsx';
import { JobsTable, type Row } from './JobsTable.tsx';
import { PagesList } from './PagesList.tsx';

function Jobs() {
  const { data: jobs, setData, error, setError, reload } = useData<Job[]>('/jobs');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [choices, setChoices] = useState<Choices>({});
  const [keepMissing, setKeepMissing] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  const fields = useMemo(() => findFields(jobs ?? []), [jobs]);
  const active = Object.entries(choices).filter(([, c]) => isActive(c));
  const rows = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const on = Object.entries(choices).filter(([, c]) => isActive(c));
    return (jobs ?? []).flatMap((job): Row[] => {
      if (status ? job.status !== status : job.status === 'hidden') return [];
      const text = [job.title, job.company, job.location, job.description, ...Object.values(job.attributes).map(show)].join(' ').toLowerCase();
      if (!words.every((w) => text.includes(w))) return [];
      const notStated: string[] = [];
      for (const [key, choice] of on) {
        const result = meets(job.attributes[key], choice);
        if (result === false || (result === null && !keepMissing)) return [];
        if (result === null) notStated.push(key);
      }
      return [{ ...job, notStated }];
    });
  }, [jobs, search, status, choices, keepMissing]);

  const patch = useCallback(async (id: number, change: { status?: Status; notes?: string }) => {
    try {
      const next = await send<Job>(`/jobs/${id}`, 'PATCH', change);
      setData((all) => all?.map((j) => (j.id === id ? next : j)));
      setError(undefined);
      return true;
    } catch (e) { setError((e as Error).message); return false; }
  }, [setData, setError]);
  const onStatus = useCallback((id: number, next: Status) => void patch(id, { status: next }), [patch]);
  const job = jobs?.find((j) => j.id === selected);

  if (!jobs) return error
    ? <div className="state" role="alert"><p>{error}</p><button type="button" onClick={reload}>Try again</button></div>
    : <p className="state" role="status">Loading jobs…</p>;
  if (!jobs.length) return <div className="state"><h1>No jobs saved yet</h1><p>In your AI tool, type <code>/find</code> and the kind of job you want. In Codex, type <code>$find</code>.</p></div>;

  return (
    <div className={job ? 'layout with-details' : 'layout'}>
      <h1 className="sr-only">Jobs</h1>
      <div className="toolbar">
        <input type="search" aria-label="Search jobs" placeholder="Search jobs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Show status" value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
          <option value="">All but hidden</option>
          {Object.entries(STATUS_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
        <button type="button" className="filters-button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>Filters{active.length ? ` (${active.length})` : ''}</button>
        <span role="status" className="muted">{rows.length} {rows.length === 1 ? 'job' : 'jobs'}</span>
        {active.length > 0 && <button type="button" className="link" onClick={() => setChoices({})}>Clear filters</button>}
      </div>
      {error && <p role="alert" className="error toolbar">{error}</p>}
      <section className={filtersOpen ? 'filters open' : 'filters'} aria-label="Filters">
        <label className="check"><input type="checkbox" checked={keepMissing} onChange={(e) => setKeepMissing(e.target.checked)} /><span>Keep jobs that don't say</span></label>
        <AutoFilters fields={fields} choices={choices} onChange={setChoices} />
      </section>
      <div className="results">
        {rows.length ? <JobsTable rows={rows} selected={selected} onSelect={setSelected} onStatus={onStatus} /> : <p className="state">No jobs match. Clear a filter or change the search.</p>}
      </div>
      {job && <Details key={job.id} job={job} onClose={() => setSelected(null)} onStatus={onStatus} onNotes={(id, notes) => patch(id, { notes })} />}
    </div>
  );
}

export function App() {
  const [tab, setTab] = useState<'jobs' | 'pages'>('jobs');
  return (
    <>
      <header className="top">
        <strong>Job tracker</strong>
        <nav aria-label="Main">
          <button type="button" aria-current={tab === 'jobs' ? 'page' : undefined} onClick={() => setTab('jobs')}>Jobs</button>
          <button type="button" aria-current={tab === 'pages' ? 'page' : undefined} onClick={() => setTab('pages')}>Pages</button>
        </nav>
      </header>
      <main>{tab === 'jobs' ? <Jobs /> : <PagesList />}</main>
    </>
  );
}
