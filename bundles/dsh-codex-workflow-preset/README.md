# Workflow presets

Local DSH Agent Preset bundle (version `1.1.0`) containing three presets:

- `codex-dsh-lead` — **Codex 主控模式**: Codex ACP lead persona, read-only DSH file/search tools, `subagent` delegation defaulting to `dsh-worker`, completion/status message controls, Agent Teams tools when enabled. DSH file write/edit/bash are not mounted.
- `acp-dsh-lead` — **ACP 主控模式**: lead mode for an ACP CLI session such as Qoder CLI. It uses the same DSH tools and worker delegation defaults as `codex-dsh-lead`; only the persona differs.
- `dsh-worker` — **DSH 执行模式**: worker persona, file read/write/edit, terminal, search, jobs, todo, status/message tools, and Agent Teams tools when enabled. No `subagent` tool.

## Worker default route

The lead's `tool-subagent` owns the child defaults:

```yaml
agentOptions:
  provider: opencode-go
  model: deepseek-v4.1-flash
  reasoningEffort: high
```

`modelSelection: true` and `modelDiscovery: true` are enabled, so the lead tool also exposes `provider`, `model`, `reasoning_effort` and `list_subagent_models`. Omitting those fields uses the fixed default above. The default DeepSeek worker keeps `reasoningEffort: high`.

To run a worker on an ACP CLI route such as Qoder CLI, the Host's `subagent-model-selection-settings` must authorize the exact provider and model id. Use the actual model id advertised by the ACP agent (from the DSH model picker, `list_subagent_models`, or `qoder --list-models`); do not treat `dsh-acp:current-config` as a stable Qoder model route. `scripts/render-qoder-subagent-settings.mjs --model <id>` renders the optional fragment while preserving the DeepSeek default. Explicitly passing provider and model without `reasoning_effort` clears the tool's default `high`; omit `reasoning_effort` for an ACP worker unless that agent advertises the requested effort.

The dependency provider route and API credentials are configured in the DSH profile, not in this bundle. If your provider id/model differs, edit `cordis.patch.yml` in this bundle, reinstall/reload it and update the related DSH settings.

Version `1.1.0` adds `acp-dsh-lead` and ACP CLI worker selection guidance. Version `1.0.4` was the previous packaging baseline. See the top-level [`docs/verification.md`](../../docs/verification.md) for the tested state.

See the top-level [`docs/import-guide.md`](../../docs/import-guide.md) for installation and requirements.
