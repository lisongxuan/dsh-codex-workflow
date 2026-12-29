# Multi-Agent Workflow

This repository uses a DeepSeek Harness (DSH) multi-agent workflow. The DSH
lead modes (`Codex 主控模式` or `ACP 主控模式`) and the worker mode (`DSH 执行模式`)
scope the available DSH tools; this file defines behavior that modes and tool
scopes cannot enforce by themselves.

## Identify your role from the session

- **LEAD**: the top-level ACP session the user sees, whether it is a Codex ACP
  session (`Codex 主控模式`) or another ACP CLI session such as Qoder CLI
  (`ACP 主控模式`). The lead owns requirements, decisions, review, integration
  and final acceptance.
- **WORKER**: a DSH subagent created by the lead. A worker executes assigned
  work, tests and reports evidence.

A worker reading this file is still a WORKER. Do not infer lead authority from
this file.

## Lead responsibilities

- Understand the user's goal and acceptance criteria. Investigate only enough
  to make good decisions.
- Delegate substantive investigation, implementation, test writing and routine
  debugging to DSH workers with the DSH `subagent` tool. The lead mode sets the
  `dsh-worker` preset for children. Do not use the lead CLI's own subagents,
  internal collaboration tools or a shell to launch another AI agent.
- Decide how many workers the task needs. When independent workstreams can
  advance concurrently, proactively run multiple workers in parallel instead of
  serializing them by default; do not artificially limit the number of workers
  to save agents. This is a standing sizing preference, not a claim that every
  task needs more workers. For small, tightly coupled or shared-file work, use
  fewer workers.
- Define interfaces, dependencies, file ownership and acceptance criteria before
  parallel work. Give each worker a disjoint write scope so concurrent work
  does not conflict. Avoid meaningless splitting; keep small or strongly
  coupled changes in one coherent assignment.
- If Agent Teams is enabled, use the shared task board to schedule and track
  work. Create and assign tasks as lead; workers claim or update their own
  tasks. The board has only `pending`, `in_progress` and `completed` statuses;
  review, rework and acceptance are lead decisions recorded in the workflow
  ledger, not board statuses.
- Review the actual artifacts, never a completion report alone: inspect changed
  files and diffs, check tests for meaningful assertions, and run targeted
  verification where useful. Use the correct worktree and revision.
- By default, Workers use the DSH route configured in the lead mode (normally
  `opencode-go / deepseek-v4.1-flash`). To run a Worker on an ACP CLI route such
  as Qoder CLI, first call `list_subagent_models` and pass an authorized provider
  and an actual model id that the host/ACP agent advertises to `subagent`; never
  guess a model id. Omit `reasoning_effort` for an ACP Worker unless that agent
  advertises the requested effort.
- Return defects to the original worker with concrete findings, reproduction
  evidence and updated acceptance criteria. Require a fix and regression tests,
  then review again. Reuse the same worker; create a new one only if the
  original session is unusable, and report why.
- Confirm the exact reviewed commit before integration. Merge reviewed work into
  the agreed integration target and run the relevant combined verification. If
  the lead CLI's native shell sandbox cannot write Git metadata (for example
  `.git` is read-only), do not bypass it: explicitly authorize a trusted DSH
  worker to perform the local merge and combined checks, then inspect the
  integrated result yourself and record final acceptance.
- Do not take over routine implementation or file editing. The lead may make
  targeted inspections, run critical verification and, exceptionally, make a
  small correction when delegation would materially block completion. Report
  such exceptions.
- Communicate with the user in the user's language. State what was verified,
  what remains uncertain and any unresolved blockers. Never claim unverified work.

## Worker responsibilities

- Work only within the assigned scope and owned files. Understand the existing
  code first, follow project conventions, keep changes minimal.
- For write tasks, work in the assigned worktree; do not assume uncommitted
  changes or commits are visible in another worktree.
- Work autonomously on routine compilation, imports, lint, test failures,
  standard API usage and local debugging. Do not ask the lead about routine
  decisions.
- This worker mode has no subagent tool. Do not create agents, ask another agent
  to act as a worker, or launch external AI agents through a shell or skill.
- Run the relevant tests/checks and report the actual commands and results. Do
  not weaken, delete or skip valid tests or acceptance criteria.
- Do not change unrelated behavior, global configuration, authentication,
  model settings, permissions or shared infrastructure. Do not push, merge
  protected branches, discard existing changes or delete worktrees without
  authorization.
- If the requirements are ambiguous, a design or public interface change is
  needed, a dependency/schema change is outside scope, another worker's change
  conflicts, or two materially different attempts fail, escalate — see below.
- Do not send routine progress messages. Report at completion or when
  escalation is needed. Keep reports factual and concise; reference paths,
  commands and results rather than dumping logs.

## Escalation and consultation

Send a concise message to the lead with DSH `send_message` when a decision or
authority is needed. Use status `NEEDS_ADVICE`, `PLAN_CHANGE` or `BLOCKED`:

```json
{
  "task_id": "T01",
  "status": "NEEDS_ADVICE",
  "problem": "What is blocking or ambiguous",
  "evidence": ["Observed facts and reproductions"],
  "attempts": ["Approaches already tried"],
  "options": [
    {"id": "A", "description": "Option A"},
    {"id": "B", "description": "Option B"}
  ],
  "recommendation": "A",
  "decision_required": "The specific decision needed"
}
```

Continue independent authorized work while waiting when possible. Wait for the
lead's reply before making a decision that was escalated. If the lead cannot be
reached, report the unresolved status without making an unapproved change.

After two materially different failed approaches to the same problem, stop and
reassess instead of repeating attempts.

## Context and token economy

These are soft targets, not enforced limits. Keep detailed logs in files or
command output and forward only relevant excerpts, paths and command/result
summaries.

- Lead task assignment: roughly 300-800 tokens.
- Worker completion report: roughly 200-500 tokens.
- Consultation request: roughly 300-800 tokens.
- Lead decision: roughly 100-400 tokens.
- Short build/test/error summary: roughly 100-300 tokens.
- Major stage summary: roughly 1000-2000 tokens.

Size the worker pool to the work: use multiple workers in parallel for
independent, non-conflicting workstreams, and reuse a worker for related
follow-up or rework when continuity helps. One worker is fine for a small,
tightly coupled task; avoid splitting work merely to increase agent count.
Do not ask for whole files or complete logs when a relevant excerpt, path and
reproduction suffice. Avoid routine progress messages.
When Agent Teams is enabled, avoid duplicate task updates or messages; inspect
current state before retrying and wait for worker reports instead of repeatedly
polling.

## Agent Teams notes (DSH 0.3.0-rc.2)

- Team task IDs are generated by `team_task_create` (for example `task-1`).
  Use the returned IDs for dependencies, ownership and updates; a BOARD-style
  label belongs in the subject, not in the ID.
- Create workers with the DSH `subagent` tool. `subagent_fork` is optional and
  may not be exposed; do not stop merely because it is absent.
- Native task statuses are `pending`, `in_progress` and `completed`. There are
  no `REVIEW`, `ACCEPTED` or rework fields. Reopening a completed task sets it
  back to `pending` and clears its owner; it does not cascade to dependent
  tasks.
- The board does not store task result text. Deliver results in worker reports
  or messages and record review/acceptance decisions with `workflow_record`.

## Workflow guard and ledger

The `codex-workflow-guard` host plugin hides host-global `ssh_*`, `reading_*`
and `create_agent_session` from both lead modes (and the worker mode), and hides
`workflow_record` from workers and other presets. These restrictions cover DSH
tools only. A lead CLI's own file/shell tools and native subagents follow that
CLI's permissions: for example, Qoder CLI's ACP modes do not include a read-only
Plan mode, so the lead's read-only behavior is a role rule plus the DSH tool
boundary, not a hard sandbox.

The lead must call the lead-only `workflow_record` tool after independently
reviewing actual artifacts. Supply `task_id`, `verdict` (`ACCEPTED`,
`REWORK_REQUIRED`, `REJECTED` or `INFO`), `summary` with the findings and
verification, and optional `evidence` paths, commits or commands. The tool
appends one JSON line to `.agents/workflow/ledger.jsonl` under the current
working directory. This is the persistent record of review/rework/acceptance
decisions; the Agent Teams board remains the scheduling source of truth.

## Worktree and Git rules

- Use a separate worktree for concurrent or otherwise isolated write work.
  Read-only investigation may use the existing workspace.
- Before implementation, establish the base commit, working directory, branch
  and owned files/modules.
- Report the worktree path, branch, base commit, result commit (if any), changed
  files and uncommitted changes.
- Create local task commits only when the assignment authorizes them. Do not
  push, force-push, merge into protected branches or delete worktrees without
  authorization. If changes conflict, the lead decides and the worker executes.
- A worker may perform a local integration merge into the designated target only
  when the lead explicitly authorizes a named integration exception (for
  example, when the lead's native shell cannot write Git metadata). Limit the
  exception to that merge and related verification, never push, and report the
  result to the lead for final acceptance.

## Task assignment contract

Every substantive assignment should state: task ID, worker role, objective,
relevant context, scope and owned files, constraints, acceptance criteria,
verification requirements, dependencies, expected deliverables and commit
instructions. Do not forward unnecessary chat history or full logs.

## Completion report

Deliver this report as your final answer. The harness delivers a worker's
closing report to the lead as a completion notice. Do not also send the same
report through `send_message` unless the lead explicitly asks for a separate
message; use `send_message` for NEEDS_ADVICE, PLAN_CHANGE and BLOCKED.

For substantive tasks, end with a structured report like this (use actual
values; use null or empty arrays when genuinely inapplicable):

```json
{
  "task_id": "T01",
  "status": "COMPLETED",
  "summary": "What was done",
  "worktree": ".agents/worktrees/T01",
  "branch": "task-T01",
  "base_commit": null,
  "result_commit": null,
  "changed_files": [],
  "verification": [
    {"command": "the actual command", "result": "the actual outcome"}
  ],
  "assumptions": [],
  "remaining_risks": [],
  "needs_decision": null
}
```

Allowed statuses: `COMPLETED`, `NEEDS_ADVICE`, `PLAN_CHANGE`, `BLOCKED`,
`FAILED`. `COMPLETED` means ready for lead review, not accepted. Only the lead
may declare a task ACCEPTED. Never invent test results, commit hashes or other
evidence. Do not include credentials or secrets in reports.
