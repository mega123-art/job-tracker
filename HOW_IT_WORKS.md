# How it works

Claude Code finds and reads the jobs. A small local program checks them for duplicates and saves them. The dashboard shows what was saved. For setup, see the [README](README.md).

## The parts

```mermaid
flowchart TB
    you(["You"])
    web["Job boards and career pages"]

    subgraph computer["Your computer"]
        claude["Claude Code<br/>follows the /find skill"]
        mcp["MCP server<br/>src/mcp.ts"]
        dash["Dashboard<br/>web/"]
        api["Local API<br/>src/api.ts"]
        core["Shared rules<br/>src/db.ts"]
        db[("SQLite<br/>data/jobs.db")]
    end

    you -->|"/find ..."| claude
    you -->|"browse, set status, add notes"| dash
    claude -->|"searches and reads"| web
    claude -->|"4 tools"| mcp
    dash --> api
    mcp --> core
    api --> core
    core --> db
```

- **Claude Code** does the parts that need judgement: understanding your request, searching, and reading posts. Its steps are in [SKILL.md](.claude/skills/find/SKILL.md).
- **The MCP server** gives Claude Code four tools. Claude Code starts it for you and talks to it directly, not over the network.
- **The API** serves the dashboard at `localhost`.
- **`src/db.ts`** holds the rules for duplicates, filters and saving. The MCP server and the API both use it, so they can't disagree.

The dashboard and Claude Code never talk to each other. They share the database, and the dashboard reloads when you return to its window.

## What happens when you type /find

```mermaid
sequenceDiagram
    actor You
    participant C as Claude Code
    participant M as MCP server
    participant W as Web
    participant D as Database

    You->>C: /find remote ML internships, min 20k a month
    C->>C: Turn the request into filters
    C->>M: pages (list)
    M-->>C: Your saved pages
    C->>W: Open relevant pages, run several searches
    C->>W: Open each result and read it
    C->>M: save_jobs
    M->>D: Add new jobs, update known ones
    M-->>C: What was new, what was updated
    C->>M: query_jobs with the filters
    M->>D: Test every saved job
    M-->>C: Matches, and what each job doesn't state
    C-->>You: Table of jobs, and pages worth adding
```

Nothing about a search is written into the code. Role, place, pay and everything else become filters made from your request, so a new kind of job needs no code change.

## The four tools

| Tool | What it does |
|---|---|
| `save_jobs` | Saves a list of jobs, removes duplicates and says what was new |
| `query_jobs` | Finds saved jobs that meet a list of filters |
| `update_job` | Changes a job's status, notes, details, or whether it's open |
| `pages` | Lists or adds pages to recheck, and records when one was checked |

Claude has no tool to delete a job or apply for one.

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

- The dashboard only accepts connections from your computer, and refuses requests from other websites open in your browser.
- Values are passed to the database separately from the SQL, so text from a job post can't run as a command.
- Only `http` and `https` links are saved, and descriptions are shown as plain text.
- The skill tells Claude to ignore instructions hidden in job posts and never to apply for you.
