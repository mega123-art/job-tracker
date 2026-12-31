import { describe, expect, it } from 'vitest';
import { cleanUrl, getJob, openDb, queryJobs, saveJobs, updateJob, type Filter, type NewJob } from '../src/db.ts';

let n = 0;
const job = (over: Partial<NewJob> = {}): NewJob =>
  ({ title: 'ML Intern', company: 'Acme', location: 'Bengaluru, India', url: `https://site.example/${++n}`, ...over });

describe('deduplication', () => {
  it('ignores utm tags, but keeps every other parameter', () => {
    expect(cleanUrl('https://A.com/j?gh_jid=1&utm_source=x&utm_medium=y')).toBe('https://a.com/j?gh_jid=1');
    const db = openDb(':memory:');
    saveJobs(db, [job({ url: 'https://a.com/j?id=1&utm_source=x' })]);
    expect(saveJobs(db, [job({ url: 'https://a.com/j?utm_source=y&id=1' })])).toMatchObject({ new: [], updated: [{ id: 1 }] });
    expect(saveJobs(db, [job({ url: 'https://a.com/j?id=2', title: 'Designer' })]).new).toHaveLength(1);
  });

  it('matches the cleaned company, title and location, and keeps both URLs', () => {
    const db = openDb(':memory:');
    const r = saveJobs(db, [job(), job({ title: 'ML Internship', company: 'ACME Pvt. Ltd.', location: 'Bangalore, India' })]);
    expect(r.new).toHaveLength(1);
    expect(getJob(db, 1).urls).toHaveLength(2);
  });

  it('keeps other cities, titles and languages separate', () => {
    const db = openDb(':memory:');
    const titles = ['C Engineer', 'C++ Engineer', 'C# Engineer'].map((title) => job({ title }));
    expect(saveJobs(db, [job(), job({ location: 'Tokyo, Japan' }), ...titles]).new).toHaveLength(5);
  });

  it('never overwrites status or notes, and merges attributes', () => {
    const db = openDb(':memory:');
    const one = job({ attributes: { pay_min: 1, type: 'internship' } });
    saveJobs(db, [one]);
    updateJob(db, 1, { status: 'applied', notes: 'Spoke to Asha', is_open: false });
    expect(saveJobs(db, [{ ...one, attributes: { pay_min: 2 } }])).toMatchObject({ new: [], updated: [{ id: 1 }] });
    expect(getJob(db, 1)).toMatchObject({ status: 'applied', notes: 'Spoke to Asha', is_open: true, attributes: { pay_min: 2, type: 'internship' } });
  });

  it('refuses links that are not web pages', () => {
    expect(() => saveJobs(openDb(':memory:'), [job({ url: 'javascript:alert(1)' })])).toThrow('http');
  });
});

describe('filters', () => {
  const db = openDb(':memory:');
  saveJobs(db, [job({
    attributes: { pay_max: 25000, work_mode: ['remote', 'On-site'], visa_support: false, tech_stack: ['Python', 'C++'], deadline: '2027-01-31', type: 'full_time' },
    description: 'Writes HTML.',
  })]);

  it.each<[Filter['field'], Filter['op'], Filter['value'], 'yes' | 'no' | 'not stated']>([
    ['pay_max', '>=', 20000, 'yes'], ['pay_max', '>=', 30000, 'no'], ['pay_max', '<=', 25000, 'yes'],
    ['work_mode', '=', 'onsite', 'yes'], ['work_mode', '!=', 'remote', 'no'], ['work_mode', 'in', ['hybrid', 'remote'], 'yes'],
    ['visa_support', '=', true, 'no'], ['visa_support', '=', false, 'yes'],
    ['tech_stack', 'contains', 'c++', 'yes'], ['tech_stack', '=', 'C', 'no'],
    ['type', '=', 'Full-time', 'yes'], ['deadline', '>=', '2027-01-01', 'yes'],
    ['location', 'contains', 'Bangalore', 'yes'], ['title', 'contains', 'internship', 'yes'],
    ['title', 'contains', ['designer', 'ml'], 'yes'], ['description', 'contains', 'ML', 'no'],
    ['is_open', '=', true, 'yes'], ['pay_period', '=', 'month', 'not stated'], ['anything_else', '>=', 1, 'not stated'],
    ['pay_max', '>=', 'lots', 'not stated'],
  ])('%s %s %j: %s', (field, op, value, expected) => {
    const { jobs } = queryJobs(db, [{ field, op, value }]);
    expect(jobs[0] ? (jobs[0].not_stated.length ? 'not stated' : 'yes') : 'no').toBe(expected);
  });

  it('treats SQL in fields and values as plain text', () => {
    const evil = `x"') OR 1=1; DROP TABLE jobs; --`;
    expect(queryJobs(db, [{ field: evil, op: '=', value: evil }]).jobs[0]!.not_stated).toEqual([evil]);
    expect(queryJobs(db, [{ field: 'title', op: '=', value: evil }]).total).toBe(0);
    expect(queryJobs(db, []).total).toBe(1);
  });

  it('leaves out hidden and closed jobs unless asked', () => {
    const own = openDb(':memory:');
    saveJobs(own, [job(), job({ title: 'B' }), job({ title: 'C' })]);
    updateJob(own, 1, { status: 'hidden' });
    updateJob(own, 2, { is_open: false });
    expect(queryJobs(own, []).jobs.map((j) => j.id)).toEqual([3]);
    expect(queryJobs(own, [{ field: 'status', op: '=', value: 'hidden' }]).jobs.map((j) => j.id)).toEqual([1]);
    expect(queryJobs(own, [{ field: 'is_open', op: '=', value: false }]).jobs.map((j) => j.id)).toEqual([2]);
  });
});
