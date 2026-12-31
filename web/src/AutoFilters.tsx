import { useState } from 'react';
import { label, show, type Job, type Value } from './client.ts';

type Kind = 'choice' | 'number' | 'date' | 'text';
export interface Field { key: string; kind: Kind; options: { value: string; count: number }[] }
export interface Choice { picked?: string[]; min?: string; max?: string; text?: string }
export type Choices = Record<string, Choice>;

const texts = (value: Value) => (Array.isArray(value) ? value : [show(value)]);

/** Works out one filter per attribute from the values jobs actually have. Nothing here knows any field by name. */
export function findFields(jobs: Job[]): Field[] {
  const byKey = new Map<string, Value[]>();
  for (const job of jobs) for (const [key, value] of Object.entries(job.attributes)) byKey.set(key, [...(byKey.get(key) ?? []), value]);
  return [...byKey].map(([key, values]) => {
    const counts = new Map<string, { value: string; count: number }>();
    for (const text of values.flatMap(texts)) {
      const entry = counts.get(text.toLowerCase()) ?? { value: text, count: 0 };
      entry.count++;
      counts.set(text.toLowerCase(), entry);
    }
    const options = [...counts.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    let kind: Kind = 'choice';
    if (values.every((v) => typeof v === 'number')) kind = 'number';
    else if (values.every((v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v))) kind = 'date';
    // Mostly different sentences, such as pay as written, are searched rather than listed.
    else if (values.every((v) => typeof v === 'string') && options.length > 4 && options.length > values.length / 2) kind = 'text';
    return { key, kind, options };
  });
}

export const isActive = (c: Choice | undefined) => Boolean(c && (c.picked?.length || c.min || c.max || c.text?.trim()));

/** null means the job doesn't state it. */
export function meets(value: Value | undefined, choice: Choice): boolean | null {
  if (value === undefined) return null;
  if (choice.picked?.length) return texts(value).some((t) => choice.picked!.includes(t.toLowerCase()));
  if (choice.text?.trim()) return show(value).toLowerCase().includes(choice.text.trim().toLowerCase());
  const compare = (limit: string) => (typeof value === 'number' ? value - Number(limit) : String(value).localeCompare(limit));
  return (!choice.min || compare(choice.min) >= 0) && (!choice.max || compare(choice.max) <= 0);
}

function Options({ field, choice, onChange }: { field: Field; choice: Choice; onChange: (c: Choice) => void }) {
  const [all, setAll] = useState(false);
  const picked = choice.picked ?? [];
  return (
    <>
      {(all ? field.options : field.options.slice(0, 8)).map(({ value, count }) => {
        const key = value.toLowerCase();
        return (
          <label key={key} className="check">
            <input type="checkbox" checked={picked.includes(key)}
              onChange={(e) => onChange({ picked: e.target.checked ? [...picked, key] : picked.filter((p) => p !== key) })} />
            <span>{value}</span><span className="count">{count}</span>
          </label>
        );
      })}
      {field.options.length > 8 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${field.options.length}`}</button>}
    </>
  );
}

export function AutoFilters({ fields, choices, onChange }: { fields: Field[]; choices: Choices; onChange: (next: Choices) => void }) {
  return fields.map((field) => {
    const choice = choices[field.key] ?? {};
    const name = label(field.key);
    const set = (next: Choice) => onChange({ ...choices, [field.key]: next });
    return (
      <details key={field.key} className="field">
        <summary>{name}{isActive(choice) && <span className="dot" role="img" aria-label="filter on" />}</summary>
        <div role="group" aria-label={name}>
          {field.kind === 'choice' && <Options field={field} choice={choice} onChange={set} />}
          {field.kind === 'text' && <input type="search" aria-label={`${name} contains`} placeholder="Contains…" value={choice.text ?? ''} onChange={(e) => set({ text: e.target.value })} />}
          {(field.kind === 'number' || field.kind === 'date') && (['min', 'max'] as const).map((side) => (
            <label key={side} className="bound">{side === 'min' ? 'From' : 'To'}
              <input type={field.kind} value={choice[side] ?? ''} onChange={(e) => set({ ...choice, [side]: e.target.value })} />
            </label>
          ))}
        </div>
      </details>
    );
  });
}
