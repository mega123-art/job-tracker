import { describe, expect, it } from 'vitest';
import { findBoard, readBoard } from '../src/boards.ts';

const feed = (data: unknown) => { const asked: string[] = []; return { asked, get: async (url: string) => { asked.push(url); return data; } }; };

describe('company boards', () => {
  it('finds the company and job in each kind of link', () => {
    const read = (url: string) => { const { company, job } = findBoard(url); return [company, job]; };
    expect(read('https://job-boards.greenhouse.io/acme/jobs/12?utm_source=x')).toEqual(['acme', '12']);
    expect(read('https://job-boards.eu.greenhouse.io/acme')).toEqual(['acme', undefined]);
    expect(read('https://boards.greenhouse.io/embed/job_app?for=acme&token=12')).toEqual(['acme', '12']);
    expect(read('https://jobs.lever.co/acme/ab-1/apply')).toEqual(['acme', 'ab-1']);
    expect(read('https://jobs.ashbyhq.com/Acme%20Labs/ab-1')).toEqual(['Acme Labs', 'ab-1']);
  });

  it('refuses every other site', () => {
    for (const url of ['https://example.com/acme', 'https://jobs.lever.co.evil.example/acme', 'https://jobs.lever.co/', 'http://127.0.0.1/acme', 'https://boards.greenhouse.io/embed/job_board?for=..']) {
      expect(() => findBoard(url), url).toThrow('Not a company board');
    }
  });

  it('lists matching titles, then reads chosen jobs and reports closed ones', async () => {
    const { asked, get } = feed({ jobs: [
      { id: 1, title: 'ML Internship', location: { name: 'Berlin' }, absolute_url: 'https://acme.example/1', first_published: '2026-12-01T00:00:00Z', content: '&lt;p&gt;Build &amp;amp; ship&lt;/p&gt;', pay_input_ranges: [{ min_cents: 200000, max_cents: 250000, currency_type: 'EUR', title: 'Monthly' }] },
      { id: 2, title: 'HTML Designer', location: { name: 'Berlin' }, absolute_url: 'https://acme.example/2', content: '' },
    ] });
    const listed = await readBoard('https://boards.greenhouse.io/acme', { titles: ['ML intern', 'ML'] }, get);
    expect(listed).toMatchObject({ open: 2, matching: 1, jobs: [{ id: '1', pay: '2000-2500 EUR (Monthly)' }] });
    expect(listed.jobs[0]).not.toHaveProperty('description');
    expect(await readBoard('https://boards.greenhouse.io/acme', { ids: ['1', '9'] }, get)).toMatchObject({ jobs: [{ description: 'Build & ship' }], not_open: ['9'] });
    expect(asked[0]).toContain('https://boards-api.greenhouse.io/v1/boards/acme/jobs');
  });

  it('reads Lever, including its EU address', async () => {
    const { asked, get } = feed([{ id: 'a', text: 'Engineer', categories: { allLocations: ['Paris', 'Rome'], commitment: 'Full-time' }, createdAt: 0, hostedUrl: 'https://jobs.eu.lever.co/acme/a', workplaceType: 'hybrid',
      salaryRange: { min: 5, max: 5, currency: 'EUR', interval: 'per-year-salary' }, descriptionPlain: 'Hi', lists: [{ text: 'Needs', content: '<li>SQL</li>' }] }]);
    const { jobs } = await readBoard('https://jobs.eu.lever.co/acme/a', {}, get);
    expect(jobs).toMatchObject([{ location: 'Paris; Rome', work_mode: 'hybrid', pay: '5 EUR per-year-salary', description: 'Hi\n\nNeeds\n- SQL' }]);
    expect(asked[0]).toContain('https://api.eu.lever.co/');
  });

  it('reads Ashby, without unlisted jobs or hidden pay', async () => {
    const base = { title: 'Engineer', location: 'Oslo', jobUrl: 'https://jobs.ashbyhq.com/acme/a', isListed: true, compensation: { compensationTierSummary: '$1' } };
    const { get } = feed({ jobs: [{ ...base, id: 'a', isRemote: true }, { ...base, id: 'b', shouldDisplayCompensationOnJobPostings: false, workplaceType: 'OnSite' }, { ...base, id: 'c', isListed: false }] });
    const { jobs } = await readBoard('https://jobs.ashbyhq.com/acme', { titles: ['engineer'] }, get);
    expect(jobs).toMatchObject([{ id: 'a', pay: '$1', work_mode: 'remote' }, { id: 'b', work_mode: 'onsite' }]);
    expect(jobs[1]).not.toHaveProperty('pay');
  });

  it('narrows by place, keeps jobs that name none, and says when some are left out', async () => {
    const base = { title: 'Engineer', jobUrl: 'https://jobs.ashbyhq.com/acme/a' };
    const { get } = feed({ jobs: [{ ...base, id: 'a', location: 'Oslo' }, { ...base, id: 'b', location: 'Lima', isRemote: true }, { ...base, id: 'c' }, { ...base, id: 'd', location: 'Lima' }] });
    const ids = async (places: string[]) => (await readBoard('https://jobs.ashbyhq.com/acme', { titles: ['engineer'], places }, get)).jobs.map((j) => j.id);
    expect(await ids(['oslo'])).toEqual(['a', 'c']);
    expect(await ids(['oslo', 'remote'])).toEqual(['a', 'b', 'c']);
    const many = feed({ jobs: Array.from({ length: 103 }, (_, i) => ({ ...base, id: String(i) })) });
    expect(await readBoard('https://jobs.ashbyhq.com/acme', { titles: ['engineer'] }, many.get)).toMatchObject({ matching: 103, not_listed: 3 });
  });
});
