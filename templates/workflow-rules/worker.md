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
  conflicts, or two materially different attempts fail, escalate — see the
  shared workflow contract.
- Do not send routine progress messages. Report at completion or when
  escalation is needed. Keep reports factual and concise; reference paths,
  commands and results rather than dumping logs.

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
