# Workflow guard

Host plugin for the local multi-agent workflow, where a Codex lead or an ACP
CLI lead (for example Qoder CLI) delegates to workers that may use DeepSeek or
an ACP CLI model.

- Removes the host-global `ssh_*`, `reading_*` and `create_agent_session` tools
  from agents composed with the `codex-dsh-lead`, `acp-dsh-lead` and
  `dsh-worker` presets.
- Registers `workflow_record` for the two lead presets only. It appends review /
  rework / acceptance decisions and supporting evidence to
  `.agents/workflow/ledger.jsonl` under the lead's current working directory.
- Hides `workflow_record` from workers and from every other agent preset.

The guard is intentionally explicit rather than wildcard-based: it currently
names the host tools that are visible in this profile. Add new names to
`HOST_TOOL_DENY` in `index.js` if another host plugin starts offering tools.

## Ledger record

`workflow_record` takes `task_id`, `verdict` (`ACCEPTED`, `REWORK_REQUIRED`,
`REJECTED` or `INFO`), `summary`, and optional `evidence`. Each call appends one
JSON object. The record includes the recording session id and an ISO timestamp.

## Limits

- This plugin can restrict DSH tools only. Codex, Qoder CLI and other ACP CLI
  native tools are outside DSH's tool registry and remain controlled by that
  CLI's own permissions and prompts. Qoder CLI's ACP modes do not include a
  read-only Plan mode, so a lead's read-only behavior is a role rule plus the
  DSH tool boundary, not a hard sandbox for its native tools.
- The ledger write resolves the session's current sandbox policy before writing.
  A `read-only` session cannot write it; `workspace-write` requires the fixed
  `.agents/workflow/ledger.jsonl` path to remain under the lead's current
  working directory. The tool is available only to the two lead presets.
- The ledger is not a replacement for the Agent Teams task board. The board owns
  task ids, dependencies, owners and status; the ledger records decisions and
  evidence text that the board cannot store.
