# Codex workflow guard

This bundle supports the local Codex-led, DeepSeek-worker workflow in DSH.

## Tool boundary

It applies a per-agent tool restriction for two agent presets:

- `codex-dsh-lead`: hides `ssh_*`, `reading_*` and `create_agent_session`, and
  keeps `workflow_record` available.
- `dsh-worker`: hides the same host-only tools plus `workflow_record`.

All other agent presets only lose `workflow_record`; their existing tools are
left alone. Restrictions are applied when an agent is created, when a live
agent changes preset before its first turn, and to live agents when the plugin
is installed or reloaded.

## Persistent review ledger

The lead should call `workflow_record` after it has checked the worker's actual
artifacts. A record has:

- `task_id` - the worker task identifier;
- `verdict` - `ACCEPTED`, `REWORK_REQUIRED`, `REJECTED` or `INFO`;
- `summary` - the decision and its evidence;
- `evidence` - optional paths, commits or test summaries.

Records are appended as JSON lines to `.agents/workflow/ledger.jsonl` under the
lead's current working directory. The tool returns the written path. It is
hidden from workers and from agents using other presets.

## Boundary and limitations

- The guard controls DSH-registered tools only. Codex's native tools are not in
  the DSH tool registry and cannot be masked here.
- The hide list is explicit for the host tools currently visible in this
  profile. A new host plugin tool must be added to the list to be hidden.
- The ledger is a decision/evidence record, not a task board. Agent Teams keeps
  task state and dependencies.
- The ledger tool writes the fixed path `.agents/workflow/ledger.jsonl` under
  the session working directory and resolves the session's current sandbox
  policy. A read-only session cannot write it; workspace-write requires the
  path to remain inside the session's writable root.
