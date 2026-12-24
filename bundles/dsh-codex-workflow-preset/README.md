# Codex workflow presets

Local DSH Agent Preset bundle containing:

- `codex-dsh-lead` — **Codex 主控模式**: lead persona, read-only DSH file/search tools, `subagent` delegation defaulting to `dsh-worker`, completion/status message controls, Agent Teams tools when enabled. DSH file write/edit/bash are not mounted.
- `dsh-worker` — **DSH 执行模式**: worker persona, file read/write/edit, terminal, search, jobs, todo, status/message tools, and Agent Teams tools when enabled. No `subagent` tool.

## Worker default route

The lead's `tool-subagent` owns the child defaults:

```yaml
agentOptions:
  provider: opencode-go
  model: deepseek-v4.1-flash
  reasoningEffort: high
```

`modelSelection: true` and `modelDiscovery: true` are enabled, so the lead tool also exposes `provider`, `model`, `reasoning_effort` and `list_subagent_models`. Omitting those fields uses the fixed default above.

The dependency provider route and API credentials are configured in the DSH profile, not in this bundle. If your provider id/model differs, edit `cordis.patch.yml` in this bundle, reinstall/reload it and update the related DSH settings.

Version `1.0.4` is the packaging baseline. Earlier development versions changed the default worker reasoning effort and lead instructions; see the top-level [`docs/verification.md`](../../docs/verification.md) for the tested state.

See the top-level [`docs/import-guide.md`](../../docs/import-guide.md) for installation and requirements.
