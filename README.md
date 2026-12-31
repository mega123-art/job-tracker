# Job tracker

Tell your AI tool what job you want. It searches the web, saves what it finds on your computer, and shows it all on a dashboard where you can filter and track your applications.

```
/find remote paid ML internships, min 20k a month
/find senior designer jobs in Berlin with visa support
```

- **Any kind of job:** any role, any country, in plain words.
- **No duplicates:** search again and it updates the jobs you already have.
- **Private:** your jobs, statuses and notes are stored on your computer.
- **You stay in control:** it never applies for you.

Works with **Antigravity**, **Claude Code**, **Codex CLI** and other AI tools that support MCP.

## Set up

You need [Node.js](https://nodejs.org) 22.12 or newer and one of the AI tools below.

1. Get the project:

   ```
   git clone https://github.com/mega123-art/job-tracker.git
   cd job-tracker
   npm install
   ```

2. Start your AI tool in that folder. If it asks, trust the folder and allow the `jobs` server.

3. Search:

   | AI tool | Start it | Search |
   |---|---|---|
   | [Antigravity](https://antigravity.google/docs/getting-started/) | `agy` | `/find` and the job you want |
   | [Claude Code](https://code.claude.com/docs) | `claude` | `/find` and the job you want |
   | [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) | `codex` | `$find` and the job you want |

Claude Code is tested. The Antigravity and Codex setups are new and not tested yet, so [tell me](https://github.com/mega123-art/job-tracker/issues) if something doesn't work.

<details>
<summary>Using another AI tool?</summary>

Add this to its MCP settings, with the full path to the project folder:

```json
{
  "mcpServers": {
    "jobs": {
      "command": "node",
      "args": ["--import", "tsx", "src/mcp.ts"],
      "cwd": "/full/path/to/job-tracker"
    }
  }
}
```

Then open the project folder in your tool and ask: "Follow `.agents/skills/find/SKILL.md` to find remote paid ML internships".

</details>

## Find jobs

Include whatever matters to you: role, place, pay, remote work, visa support, language. For remote jobs, say which country you'd work from.

It searches Hacker News, Remote OK, We Work Remotely, Himalayas, Jobicy, Arbeitnow, company job boards and the web. You get a table of matches, plus a separate list of jobs that leave something out, such as pay.

You can also just ask:

- "Mark the Acme job as applied"
- "Which saved jobs have a deadline this month?"

## Open the dashboard

In a second terminal, in the same folder:

```
npm start
```

Then open http://localhost:4317. Press Ctrl+C in the terminal to stop it.

- **Jobs:** search, sort, filter and set a status. Click a title for the description, links and your notes.
- **Pages:** save job boards or career pages you like, and searches will check them too.

## Good to know

- **Check the original post before you apply.** AI can get details wrong, and jobs close.
- **Pay isn't converted.** Name the currency and period, such as "at least €60k a year".
- **Some posts try to trick AI tools.** A separate agent with limited access reads them. If your tool asks whether `job_reader` may use saved jobs or change files, say no. See [how it stays safe](HOW_IT_WORKS.md#keeping-it-safe).
- **Sites that need a login are skipped.**

## Your data

Everything is saved in the `data` folder, which Git ignores. Your AI tool sends what it reads, including any saved jobs and notes it looks up, to the company that runs its AI model.

To back up, close the dashboard and your AI tool, then copy the `data` folder. To start over, delete it.

## If something goes wrong

| Problem | What to do |
|---|---|
| The find command isn't recognised | Start your AI tool from the project folder. |
| The `jobs` server is missing | Restart your AI tool, then trust the folder and allow the server. If Claude Code doesn't ask, run `claude mcp reset-project-choices` first. |
| The `jobs` server doesn't start | Run `npm install`, then `npm run mcp` to see the error. If it just waits, it works. Press Ctrl+C to stop it. |
| The dashboard says `EADDRINUSE` | It may already be running. If not, set the `PORT` environment variable to another number. |

## Change the code

[How it works](HOW_IT_WORKS.md) explains the parts, with diagrams.

| Path | What it does |
|---|---|
| `src/mcp.ts` | The tools your AI tool uses |
| `src/db.ts` | Database, duplicate checks and filters |
| `src/sites.ts`, `src/boards.ts` | Read job sites and company job boards |
| `src/text.ts` | Cleans text from job posts |
| `src/api.ts`, `web/` | The dashboard |
| `.claude/` | Search steps and job reader rules, plus Claude Code settings |
| `.agents/`, `.codex/` | Setup for Antigravity, Codex and other tools |

If you change the job reader's rules, copy the change to all three `job-reader` files. `npm test` checks that they match.

For live reload, run `npm run dev:api` and `npm run dev:web` in two terminals and open http://127.0.0.1:5173. Before you finish, run `npm test` and `npm run typecheck`. To test with a different database, set `JOBS_DB` to a file path.
