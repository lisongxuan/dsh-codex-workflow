# Workflow presets

Local DSH Agent Preset bundle (version `1.2.0`) containing three presets:

- `codex-dsh-lead` — **Codex 主控模式**: Codex ACP lead persona, read-only DSH file/search tools, `subagent` delegation defaulting to `dsh-worker`, completion/status message controls, Agent Teams tools when enabled. DSH file write/edit/bash are not mounted.
- `acp-dsh-lead` — **ACP 主控模式**: lead mode for an ACP CLI session such as Qoder CLI. It uses the same DSH tools and worker delegation defaults as `codex-dsh-lead`; only the persona differs.
- `dsh-worker` — **DSH 执行模式**: worker persona, file read/write/edit, terminal, search, jobs, todo, status/message tools, and Agent Teams tools when enabled. No `subagent` tool.

## Generated personas

The `persona.config.prefix` text for all three presets is generated from the repository's single rule source, `templates/workflow-rules/`:

- `common.md` — shared contract for both roles;
- `lead.md` — Lead responsibilities;
- `worker.md` — Worker responsibilities and the completion report.

Do not edit the persona prefixes in `cordis.patch.yml` by hand. Edit the rule sources and run:

```sh
node scripts/render-workflow-personas.mjs          # regenerate personas and templates/AGENTS.compat.md
node scripts/render-workflow-personas.mjs --check  # fail on drift or "{{" interpolation syntax
```

The script only replaces the `persona.config.prefix` blocks for the three presets and regenerates `templates/AGENTS.compat.md` (the legacy project template for preset versions up to 1.1.0). DSH persona prefixes are templates: complete `{{...}}` groups interpolate strictly against registered prompt variables, and unknown or malformed groups fail prompt assembly. The generator and `--check` therefore reject `{{` in rule sources and generated/committed personas.

Project `AGENTS.md` files should contain project conventions only (`templates/AGENTS.md`); it does not define the Lead/Worker workflow contract and cannot override system, developer or user instructions or system safety requirements.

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

Version `1.2.0` moves the common/Lead/Worker workflow rules into a single source and generates them into all three persona prefixes; project `AGENTS.md` now carries project conventions only, with `templates/AGENTS.compat.md` kept for older presets. Version `1.1.0` added `acp-dsh-lead` and ACP CLI worker selection guidance; `1.0.4` was the previous packaging baseline. See the top-level [`docs/verification.md`](../../docs/verification.md) for the tested state (the 1.2.0 change is covered by generator/unit checks only; no live DSH reload or session test was run yet).

See the top-level [`docs/import-guide.md`](../../docs/import-guide.md) for installation and requirements.
