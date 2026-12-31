import { fullPost, pickPosts, type Get, type Post } from './boards.ts';
import { decode, htmlToText } from './text.ts';

export const SITES = ['hackernews', 'remoteok', 'weworkremotely', 'himalayas', 'jobicy', 'arbeitnow'] as const;
export type Site = (typeof SITES)[number];

const DAY = 86_400_000;
const PER_SITE = 25;
const date = (value: unknown) => { const d = new Date(typeof value === 'number' ? value * 1000 : String(value)); return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10); };
const pay = (min: unknown, max: unknown, ...rest: unknown[]) => (min || max ? [[...new Set([min, max].filter(Boolean))].join('-'), ...rest.filter(Boolean)].join(' ') : undefined);
const each = async <T>(items: T[], load: (item: T) => Promise<Post[]>) => (await Promise.all(items.map(load))).flat();

const HN = 'https://hn.algolia.com/api/v1/search_by_date';

/** The monthly "Who is hiring?" threads, plus the jobs Y Combinator companies post there. */
async function hackernews(get: Get): Promise<Post[]> {
  const [threads, ads] = await Promise.all([get(`${HN}?tags=story,author_whoishiring&hitsPerPage=9`), get(`${HN}?tags=job&hitsPerPage=100`)]);
  const recent = (h: any, days: number) => Date.now() - h.created_at_i * 1000 < days * DAY;
  // Early in a month the new thread is still short, so the last one is read too.
  const open = threads.hits.filter((h: any) => /who is hiring/i.test(h.title) && recent(h, 40));
  const posts = await each(open, async (thread: any) => {
    const { hits } = await get(`${HN}?tags=comment,story_${thread.objectID}&hitsPerPage=1000`);
    return hits.filter((h: any) => String(h.parent_id) === thread.objectID && h.comment_text).map((h: any) => {
      const description = htmlToText(h.comment_text);
      const title = description.split('\n')[0]!;
      return { id: h.objectID, title, company: title.split('|')[0]!.trim(), location: '', posted: date(h.created_at), url: `https://news.ycombinator.com/item?id=${h.objectID}`, description, about: description };
    });
  });
  return [...posts, ...ads.hits.filter((h: any) => recent(h, 60)).map((h: any) => {
    const url = /^https?:/.test(h.url ?? '') ? h.url : `https://news.ycombinator.com/item?id=${h.objectID}`;
    return { id: h.objectID, title: h.title, company: h.title.split(/ \(YC| is hiring/i)[0], location: '', posted: date(h.created_at), url, description: htmlToText(h.job_text ?? ''), about: `${h.title} ${url} ${h.job_text ?? ''}` };
  })];
}

async function remoteok(get: Get): Promise<Post[]> {
  const list = await get('https://remoteok.com/api');
  return list.filter((j: any) => j.id && j.position).map((j: any) => ({
    id: String(j.id), title: decode(j.position), company: decode(j.company ?? ''), location: j.location ?? '', work_mode: 'remote', url: j.url, posted: date(j.date),
    pay: pay(j.salary_min, j.salary_max, 'USD per year'),
    // Remote OK ends each post with an order to use a secret word, and a code made from the reader's IP address.
    description: htmlToText(j.description ?? '').replace(/\s*Please mention the word\b[\s\S]*$/i, ''),
  }));
}

async function weworkremotely(get: Get): Promise<Post[]> {
  const xml: string = await get('https://weworkremotely.com/remote-jobs.rss', 'text');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const field = (name: string) => decode(item!.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]?.replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1') ?? '').trim();
    const [company, ...title] = field('title').split(': ');
    return {
      id: field('guid').split('/').pop()!, title: title.join(': ') || company!, company, location: [field('region'), field('country')].filter(Boolean).join('; '),
      work_mode: 'remote', type: field('type'), url: field('guid'), posted: date(field('pubDate')), description: htmlToText(field('description')),
    };
  });
}

const himalayas = (get: Get, titles: string[]) => each(titles.slice(0, 4).flatMap((t) => [1, 2].map((page) => ({ t, page }))), async ({ t, page }) => {
  const { jobs } = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(t)}&page=${page}`);
  return jobs.map((j: any) => ({
    id: j.guid.split('/').slice(-3).join('/'), title: j.title, company: j.companyName, location: (j.locationRestrictions ?? []).join('; ') || 'Worldwide', work_mode: 'remote',
    type: j.employmentType, url: j.guid, posted: date(j.pubDate), pay: pay(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod), description: htmlToText(j.description ?? ''),
  }));
});

const jobicy = (get: Get, titles: string[]) => each(titles.slice(0, 4), async (t) => {
  const { jobs = [] } = await get(`https://jobicy.com/api/jobs?count=100&tag=${encodeURIComponent(t)}`);
  return jobs.map((j: any) => ({
    id: String(j.id), title: decode(j.jobTitle), company: decode(j.companyName), location: j.jobGeo ?? '', work_mode: 'remote', type: j.jobType?.join(', '),
    url: j.url, posted: date(j.pubDate), pay: pay(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod), description: htmlToText(j.jobDescription ?? ''),
  }));
});

const arbeitnow = (get: Get) => each([1, 2, 3], async (page) => {
  const { data } = await get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
  return data.map((j: any) => ({
    id: j.slug, title: decode(j.title), company: decode(j.company_name), location: j.location ?? '', work_mode: j.remote ? 'remote' : undefined, type: j.job_types?.join(', '),
    url: j.url, posted: date(j.created_at), description: htmlToText(j.description ?? ''),
  }));
});

const LOAD: Record<Site, (get: Get, titles: string[]) => Promise<Post[]>> = { hackernews, remoteok, weworkremotely, himalayas, jobicy, arbeitnow };

// Sites ask not to be called often, so answers are reused for half an hour.
const answers = new Map<string, { at: number; body: Promise<any> }>();
const getCached: Get = (url, as = 'json') => {
  const old = answers.get(url);
  if (old && Date.now() - old.at < 30 * 60_000) return old.body;
  const body = fetch(url, { signal: AbortSignal.timeout(30_000), redirect: 'error', headers: { 'User-Agent': 'job-tracker' } }).then((r) => {
    if (!r.ok) throw new Error(`error ${r.status}`);
    return as === 'text' ? r.text() : r.json();
  });
  answers.set(url, { at: Date.now(), body });
  body.catch(() => answers.delete(url));
  return body;
};

const found = new Map<string, Post>();

/** Searches several job sites at once. One that fails is named, and the rest still answer. */
export async function searchSites({ titles, places, sites = [...SITES] }: { titles: string[]; places?: string[] | undefined; sites?: Site[] | undefined }, get: Get = getCached) {
  const results = await Promise.allSettled(sites.map((site) => LOAD[site](get, titles)));
  return {
    sites: results.flatMap((r, i) => {
      if (r.status === 'rejected') return [];
      const posts = [...new Map(r.value.map((p) => [p.id, { ...p, id: `${sites[i]}:${p.id}` }])).values()];
      for (const p of posts) found.set(p.id, p);
      return [{ site: sites[i], searched: posts.length, ...pickPosts(posts, titles, places, PER_SITE) }];
    }),
    failed: results.flatMap((r, i) => (r.status === 'rejected' ? [`${sites[i]}: ${r.reason instanceof Error ? r.reason.message : r.reason}`] : [])),
  };
}

/** The full posts, for IDs a search just returned. */
export function readPosts(ids: string[]) {
  return { jobs: ids.flatMap((id) => (found.has(id) ? [fullPost(found.get(id)!)] : [])), not_found: ids.filter((id) => !found.has(id)) };
}
