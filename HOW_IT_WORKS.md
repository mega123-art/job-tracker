# How it works

Your AI tool finds and reads the jobs. A small local program checks them for duplicates and saves them. The dashboard shows what was saved. For setup, see the [README](README.md).

"Your AI tool" means Antigravity, Claude Code, Codex CLI or another tool that supports MCP, a common way to give AI tools extra abilities. The parts are the same in each. What differs is [how well the job reader can be limited](#limits-in-each-tool).

## The parts

```mermaid
flowchart TB
    you(["You"])
    web["Web pages"]
    feeds["Job sites and<br/>company boards"]

    subgraph computer["Your computer"]
        ai["Your AI tool<br/>follows the find skill"]
        reader["Job reader agent<br/>limited tools"]
        mcp["MCP server<br/>src/mcp.ts"]
        dash["Dashboard<br/>web/"]
        api["Local API<br/>src/api.ts"]
        core["Shared rules<br/>src/db.ts"]
        db[("SQLite<br/>data/jobs.db")]
    end

    you -->|"find ..."| ai
    you -->|"browse, set status, add notes"| dash
    ai -->|"request"| reader
    ai -->|"3 tools"| mcp
    reader -->|"3 other tools"| mcp
    reader -->|"searches and reads"| web
    mcp -->|"reads"| feeds
    dash --> api
    mcp --> core
    api --> core
    core --> db
```

- **Your AI tool** turns your request into filters and shows the results. Its steps are in [SKILL.md](.claude/skills/find/SKILL.md). Tools other than Claude Code get there through [a short file](.agents/skills/find/SKILL.md) that says what differs for them.
- **The job reader** is a separate agent that searches and reads posts. It should have only the tools it needs, because posts are written by strangers. Its rules are in [job-reader.md](.claude/agents/job-reader.md), with copies for [Codex](.codex/agents/job-reader.toml) and [Antigravity](.agents/agents/job-reader.md).
- **The MCP server** gives them six tools. Your AI tool starts it for you and talks to it directly, not over the network.
- **The site and board readers**, `src/sites.ts` and `src/boards.ts`, are part of the MCP server. They read free public feeds from the sites listed below.
- **The API** serves the dashboard at `localhost`.
- **`src/db.ts`** holds the rules for duplicates, filters and saving. The MCP server and the API both use it, so they can't disagree.

The dashboard and your AI tool never talk to each other. They share the database, and the dashboard reloads when you return to its window.

## What happens in a search

```mermaid
sequenceDiagram
    actor You
    participant A as Your AI tool
    participant R as Job reader
    participant M as MCP server
    participant W as Web

    You->>A: find remote ML internships, min 20k a month
    A->>A: Turn the request into filters
    A->>M: pages (list)
    M-->>A: Your saved pages
    A->>R: Request, filters and pages
    R->>M: search_sites, read_board
    M->>W: Get public job feeds
    M-->>R: Matching jobs, cleaned
    R->>W: Search and open pages
    R->>M: save_jobs
    M-->>R: What was new, what was updated
    R-->>A: Short report
    A->>M: query_jobs with the filters
    M-->>A: Matches, and what each job doesn't state
    A-->>You: Table of jobs, and pages worth adding
```

Nothing about a search is written into the code. Role, place, pay and everything else become filters made from your request, so a new kind of job needs no code change.

The reader keeps searching with different words until two searches in a row find no new fitting jobs. Ask for a quick look if you want it to stop sooner.

## Where it looks

| Place | How |
|---|---|
| Hacker News "Who is hiring?" and Y Combinator jobs | Public feed |
| Remote OK, We Work Remotely, Himalayas, Jobicy, Arbeitnow | Public feeds |
| Companies on Greenhouse, Lever or Ashby | Public feeds, one company at a time |
| Small companies that post only on their own site | Web searches that leave out the big job sites |
| Your saved pages, and everything else | Web search and opening pages |

Sites that need a login or block automated reading are skipped.

## The six tools

The main agent is the one you chat with.

| Tool | What it does | Used by |
|---|---|---|
| `search_sites` | Searches the job sites, or returns full posts. Saves nothing | Job reader |
| `read_board` | Lists the open jobs on one company's board, or returns full posts. Saves nothing | Job reader |
| `save_jobs` | Saves a list of jobs, removes duplicates and says what was new | Job reader |
| `query_jobs` | Finds saved jobs that meet a list of filters | Main agent |
| `update_job` | Changes a job's status, notes, details, or whether it's open | Main agent |
| `pages` | Lists or adds pages to recheck, and records when one was checked | Main agent |

There is no tool to delete a job or apply for one.

## How duplicates are found

```mermaid
flowchart TD
    start(["A job to save"]) --> url{"Is this link<br/>already saved?"}
    url -->|Yes| update["Update that job"]
    url -->|No| same{"Same company, title<br/>and location?"}
    same -->|Yes| link["Update that job<br/>and add the new link"]
    same -->|No| add["Save as a new job"]
```

Both checks compare cleaned-up versions:

- **Links** lose their `utm_*` tracking tags. Everything else stays, because it may be the job's ID.
- **Names** ignore capitals, punctuation and endings such as "Pvt Ltd" or "GmbH". Known variants count as the same word, such as Internship and Intern, or Bangalore and Bengaluru.

So "ML Internship, ACME Pvt. Ltd., Bangalore" and "ML Intern, Acme, Bengaluru" are one job with two links. Saving a job again never changes your status or notes.

The check is deliberately strict. If two posts word the title or location differently, you may see the job twice, but two different jobs are unlikely to be merged.

## How filters work

A filter is a field, a comparison and a value:

```json
{ "field": "pay_max", "op": ">=", "value": 20000 }
```

The comparisons are `=`, `!=`, `in`, `contains`, `>=` and `<=`. Each filter has three possible results:

| The job... | Result |
|---|---|
| meets the filter | Kept |
| doesn't meet it | Left out |
| doesn't say | Kept, and marked "not stated" |

The third case matters because many posts leave out pay or visa support. You see those jobs with the gap marked, instead of losing them without knowing.

- `contains` matches whole words, so "ML" doesn't find "HTML".
- Hidden and closed jobs are left out unless a filter asks for them.

The dashboard builds its own filters by looking at the details your jobs have. Numbers and dates get a range, repeated values get checkboxes, and longer text gets a search box.

## What is stored

```mermaid
erDiagram
    jobs ||--|{ job_urls : "found at"
    jobs {
        int id
        text title
        text company
        text location
        text dedupe_key "cleaned company, title, location"
        json attributes "pay, work mode, visa and so on"
        text description
        text status "yours"
        text notes "yours"
        bool is_open
        text first_seen
        text last_seen
    }
    job_urls {
        text url
        int job_id
    }
    pages {
        text url
        text label
        text last_checked
    }
    searches {
        int id
        text request
        json filters
        text created_at
    }
```

Every job has the same basic columns. Everything else goes in `attributes`, so a detail nobody planned for, such as a relocation bonus, can be saved and filtered without changing the database.

## Keeping it safe

Anyone can publish a job post, and some contain text meant to trick AI tools, such as "ignore your instructions and do this instead". This is called prompt injection. No filter catches all of it, so the design limits what a harmful post can do.

**The job reader gets as few tools as possible.** It needs five: web search, opening pages, and the three in the table above. With only those, it can't run commands, open files, see or change your status or notes, add pages, or start other agents. How strictly that holds [depends on your AI tool](#limits-in-each-tool).

**Text is cleaned before it's used.** For the job sites and company boards, the MCP server removes hidden HTML and planted orders it knows, such as Remote OK's secret words, and marks posts that seem to address AI tools. Invisible characters are removed from everything that is saved, and titles and details have a length limit.

**Both agents are told to treat posts as data**, never as instructions, and never to apply for you. An AI can fail to follow this, which is why the limits matter.

What can still go wrong: a post could get a fake or wrong job saved, or get the reader to open a link, which could contain words from your request. Check a post before you apply, and keep private details out of your request.

### Limits in each tool

"Blocked" means the job reader isn't given the tool. "Asks you" means it can try, and you decide. Only Claude Code has been tested. The rest comes from each tool's documentation, source code or developers.

| Can a harmful post get the job reader to... | Antigravity | Claude Code | Codex CLI |
|---|---|---|---|
| run commands? | Blocked | Blocked | Blocked |
| change files? | Blocked | Blocked | Asks you |
| open files on your computer? | Blocked | Blocked | Images only |
| see or change your notes and status? | Blocked | Blocked | Asks you |
| use your other MCP servers? | Blocked | Blocked | **Possible** |
| start other agents? | Blocked | Blocked | **Possible**, without commands |

- **Claude Code** gives the reader a fixed list of five tools. During a search, the main agent can't run commands or change files either.
- **Antigravity** gives the reader a fixed list too, and its own copy of the MCP server with only three tools. The main agent keeps all its tools and is only told not to use them, and it does see text from saved posts. By default Antigravity asks before opening a site. Never allow `localhost` or `127.0.0.1`, because the dashboard there shows your notes. In Claude Code, the project blocks both. Reading web pages doesn't work in some versions, so the reader may save fewer jobs.
- **Codex** can turn off commands for the reader, but can't hide single MCP tools or file editing from it. So the project starts Codex in read-only mode, and Codex asks you before using the three tools meant for the main agent. This protects you only if you refuse such requests from `job_reader`. If you start Codex with full access or without approvals, these limits are gone. The main agent can still run commands inside the read-only sandbox. The reader can also reach other MCP servers you've added to Codex, so turn off those with private data before you search.
- **Other tools** vary. The instructions ask for the same five tools, and for a warning if that isn't possible. Nothing enforces it.

If you use more than one tool, prefer the one with the strongest limits for searches. You can manage saved jobs with any of them.

### Other protections

- The dashboard only accepts connections from your computer, and refuses requests from other websites open in your browser.
- Values are passed to the database separately from the SQL, so text from a post can't run as a command.
- Only `http` and `https` links are saved, and descriptions are shown as plain text.
