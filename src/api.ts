import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { z } from 'zod';
import { addPage, allJobs, listPages, openDb, removePage, STATUSES, updateJob } from './db.ts';

const db = openDb();
const port = Number(process.env.PORT ?? 4317);
// This server and the Vite dev server. Other websites open in my browser must not reach my data.
const hosts = [port, 5173].flatMap((p) => [`localhost:${p}`, `127.0.0.1:${p}`]);

const app = new Hono();
app.use(async (c, next) => {
  const origin = c.req.header('origin');
  if (!hosts.includes(c.req.header('host') ?? '') || (origin && !hosts.includes(origin.replace('http://', '')))) {
    return c.json({ error: 'Only the local dashboard can use this.' }, 403);
  }
  return next();
});
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: error instanceof z.ZodError ? error.issues.map((i) => i.message).join('; ') : error.message }, 400);
});

const JobChange = z.strictObject({ status: z.enum(STATUSES).optional(), notes: z.string().optional() });
const NewPage = z.strictObject({ url: z.url({ protocol: /^https?$/, error: 'Enter a full link, starting with https://' }), label: z.string().optional() });

app.get('/api/jobs', (c) => c.json(allJobs(db)));
app.patch('/api/jobs/:id', async (c) => c.json(updateJob(db, Number(c.req.param('id')), JobChange.parse(await c.req.json()))));
app.get('/api/pages', (c) => c.json(listPages(db)));
app.post('/api/pages', async (c) => {
  const { url, label } = NewPage.parse(await c.req.json());
  addPage(db, url, label);
  return c.json(listPages(db));
});
app.delete('/api/pages', async (c) => {
  removePage(db, z.object({ url: z.string() }).parse(await c.req.json()).url);
  return c.json(listPages(db));
});

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
if (fs.existsSync(dist)) app.use(serveStatic({ root: path.relative(process.cwd(), dist) }));

serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () => console.log(`Dashboard: http://localhost:${port}`));
