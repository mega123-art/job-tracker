import { createColumnHelper, createSortedRowModel, rowSortingFeature, sortFn_text, tableFeatures, useTable } from '@tanstack/react-table';
import { useMemo } from 'react';
import { day, label, STATUS_LABELS, type Job, type Status } from './client.ts';

export type Row = Job & { notStated: string[] };

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns: { text: sortFn_text } });
const helper = createColumnHelper<typeof features, Row>();

export function StatusSelect({ job, onChange }: { job: Job; onChange: (id: number, status: Status) => void }) {
  return (
    <select aria-label={`Status of ${job.title} at ${job.company}`} className={`status ${job.status}`} value={job.status} onChange={(e) => onChange(job.id, e.target.value as Status)}>
      {Object.entries(STATUS_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );
}

export function JobsTable({ rows, selected, onSelect, onStatus }: {
  rows: Row[]; selected: number | null; onSelect: (id: number) => void; onStatus: (id: number, status: Status) => void;
}) {
  const columns = useMemo(() => helper.columns([
    helper.accessor('title', {
      header: 'Title', sortFn: 'text',
      cell: ({ row: { original: job } }) => (
        <>
          <button type="button" className="title" onClick={() => onSelect(job.id)}>{job.title}</button>
          {!job.is_open && <span className="badge">Closed</span>}
          {job.notStated.length > 0 && <small className="missing">Not stated: {job.notStated.map(label).join(', ')}</small>}
        </>
      ),
    }),
    helper.accessor('company', { header: 'Company', sortFn: 'text' }),
    helper.accessor((j) => j.location ?? undefined, { id: 'location', header: 'Location', sortFn: 'text', sortUndefined: 'last' }),
    helper.accessor((j) => (typeof j.attributes.pay_max === 'number' ? j.attributes.pay_max : undefined), {
      id: 'pay', header: 'Pay', sortUndefined: 'last', sortDescFirst: true,
      cell: ({ row: { original: { attributes: a } } }) => a.pay_text ?? (a.paid === false ? 'Unpaid' : <span className="muted">{a.paid ? 'Paid, amount not stated' : 'Not stated'}</span>),
    }),
    helper.accessor('status', { header: 'Status', sortFn: 'text', cell: ({ row }) => <StatusSelect job={row.original} onChange={onStatus} /> }),
    helper.accessor('first_seen', { header: 'Found', sortDescFirst: true, sortFn: 'text', cell: (c) => day(c.getValue()) }),
  ]), [onSelect, onStatus]);
  const table = useTable({ features, columns, data: rows, getRowId: (row) => String(row.id) });

  return (
    <table className="jobs">
      <thead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => {
              const sorted = header.column.getIsSorted();
              return (
                <th key={header.id} aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}>
                  <button type="button" onClick={header.column.getToggleSortingHandler()}>
                    <table.FlexRender header={header} /><span aria-hidden="true">{sorted ? (sorted === 'asc' ? ' ↑' : ' ↓') : ''}</span>
                  </button>
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} className={row.original.id === selected ? 'selected' : undefined}>
            {row.getAllCells().map((cell) => (
              <td key={cell.id} data-label={String(cell.column.columnDef.header)}><div><table.FlexRender cell={cell} /></div></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
