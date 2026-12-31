# Job tracker

Ask Claude Code for any kind of job in plain words. It searches the web, saves what it finds on your computer, and shows the results on a dashboard where you can filter and track them.

```
/find remote paid ML internships, min 20k a month
/find senior designer jobs in Berlin with visa support
```

It's a personal tool for one person on one computer. It never applies for jobs for you.

## What you need

- [Node.js](https://nodejs.org) 22.12 or newer
- [Claude Code](https://code.claude.com/docs), installed and signed in. Searches count toward your Claude usage.

## Set up

1. Get the project and open its folder:

   ```
   git clone https://github.com/mega123-art/job-tracker.git
   cd job-tracker
   ```

2. Install the packages:

   ```
   npm install
   ```

3. Start Claude Code in the same folder:

   ```
   claude
   ```

4. Trust the folder and approve the `jobs` server when asked. Claude Code uses it to save jobs.

## Find jobs

In Claude Code, type `/find` and describe the job. Include whatever matters to you: role, place, pay, remote work, visa support, language. For remote work, say which country you'd work from, because many remote jobs only accept people in certain places.

Claude opens your saved pages, searches Hacker News, Remote OK, We Work Remotely, Himalayas, Jobicy, Arbeitnow and the web, and checks the job boards of companies it finds. It reads each post before saving it. It may ask for permission to open websites. You then get a table of matches, and a separate list of jobs that leave out something you asked about, such as pay.

Running the same search again updates saved jobs instead of adding them twice. Your status and notes are never overwritten.

You can also ask in plain words, for example "mark the Acme job as applied" or "which saved jobs have a deadline this month?"

## Open the dashboard

In a second terminal, in the same folder:

```
npm start
```

Then open http://localhost:4317. Press Ctrl+C in the terminal to stop it.

- **Jobs:** search, sort, filter and set a status. Click a title for the description, links and your notes. The filters are built from the details your saved jobs have, so they change as you save more.
- **Pages:** job boards or career pages that `/find` should open on relevant searches. The list starts empty, so add a few you like.

New results appear when you switch back to the dashboard window.

## Good to know

- **Pay isn't converted** between currencies or between monthly and yearly. Name both in your request, such as "at least €60k a year".
- **Details can be wrong or out of date.** Claude reads the posts, so check the original before you apply.
- **Job posts can contain text that tries to trick AI tools.** The part of Claude that reads posts can't run commands or see your files and notes, but it can still save a fake job. See [how it stays safe](HOW_IT_WORKS.md#keeping-it-safe).
- **Some sites block automated reading** or need a login. Those jobs are skipped.

## Your data

Everything you save is in `data/jobs.db` on your computer. The dashboard can only be opened from that computer. Claude Code sends what it reads, including saved jobs and notes it looks up, to Claude to do its work.

- **Back up:** stop the dashboard and Claude Code, then copy the `data` folder.
- **Start over:** stop both, then delete the `data` folder.
- **Share the project:** leave out the `data` folder. Git already ignores it.

## If something goes wrong

| Problem | What to do |
|---|---|
| `/find` isn't recognised | Start `claude` from this project's folder. |
| The `jobs` server is missing or was rejected | Run `claude mcp reset-project-choices`, restart Claude Code and approve it. |
| The `jobs` server fails to connect | Run `npm install`, then `npm run mcp` to see the error. If it waits without an error, it works. Press Ctrl+C to stop it. |
| `EADDRINUSE` when starting the dashboard | It may already be running. Otherwise set the `PORT` environment variable to another number. |
| The dashboard is empty | Run a `/find` search first. |

## Change the code

[How it works](HOW_IT_WORKS.md) explains the parts, with diagrams.

| Path | What it does |
|---|---|
| `.claude/skills/find/SKILL.md` | The steps Claude follows for `/find` |
| `.claude/agents/job-reader.md` | The limited agent that searches and reads posts |
| `src/db.ts` | Database, duplicate checks and filters |
| `src/mcp.ts` | The tools Claude Code uses |
| `src/sites.ts` | Searches Hacker News and other job sites |
| `src/boards.ts` | Reads company job boards on Greenhouse, Lever and Ashby |
| `src/text.ts` | Cleans text from job posts |
| `src/api.ts` | Local API for the dashboard |
| `web/` | The React dashboard |

For live reload, run `npm run dev:api` and `npm run dev:web` in two terminals and open http://127.0.0.1:5173. Before you finish, run `npm test` and `npm run typecheck`.

Set the `JOBS_DB` environment variable to a file path to use a different database, for example while testing.
