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
  parallel work. Give each worker a disjoint write scope so concurrent work does
  not conflict. Avoid meaningless splitting; keep small or strongly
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
  as Qoder CLI (for example provider `acp-qoder` with a Qoder model id), first
  call `list_subagent_models` and pass an authorized provider and an actual
  model id that the host/ACP agent advertises to `subagent`; never guess a model
  id; omit reasoning_effort for an ACP Worker unless that agent advertises the
  requested effort.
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
