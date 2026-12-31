---
name: find
description: Find jobs of any kind from a plain-language request, save them, and show a table. Use when I ask to find, search for or look for jobs or internships.
---

Every tool shares one set of steps: `.claude/skills/find/SKILL.md`. Read that file in full and follow it.
`$ARGUMENTS` is my request, and "Claude Code" means the tool you are. Its settings between the `---` lines are only for Claude Code.

What differs outside Claude Code:

- Don't run commands or change files during a search, other than reading these instructions.
- Step 3, in Codex: start the agent `job_reader`. Never use another agent type, because it could run commands.
- Step 3, in Antigravity: start the subagent `job-reader`. Never use another one, because it could run commands.
  If it reports that its job tools are missing, send it one message to try again. They can load a moment late.
- Step 3, in any other tool: start an agent that has only web search, opening pages, `search_sites`, `read_board` and
  `save_jobs`, with the text of `.claude/agents/job-reader.md` as its instructions.
  If you can't limit an agent like that, tell me that harmful posts would be read by an agent with all your tools,
  and ask whether to go on. Only if I agree, follow that file yourself.
