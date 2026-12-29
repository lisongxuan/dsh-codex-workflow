# Local DSH bundles

These two bundles are installed as **local** DSH plugins; they are not published to npm.

- `dsh-codex-workflow-guard` (`1.1.0`): Host plugin that applies the role tool boundary and registers the lead-only `workflow_record` tool for both lead modes.
- `dsh-codex-workflow-preset` (`1.2.0`): Agent presets `codex-dsh-lead` ("Codex 主控模式"), `acp-dsh-lead` ("ACP 主控模式") and `dsh-worker` ("DSH 执行模式"). Their persona prefixes are generated from `templates/workflow-rules/` by `scripts/render-workflow-personas.mjs`; run it with `--check` to verify drift and reject `{{` interpolation syntax.

Install both with DSH's plugin manager, for example through **Plugins → Add plugin** and selecting each directory. Keep the cloned repository at a stable path: local installations link to these directories.

The guard plugin's preset ids are constants in `dsh-codex-workflow-guard/index.js`. If you rename the preset ids, update the guard plugin accordingly. After changing either bundle, reload/reinstall it and start a new Lead session; existing sessions retain the preset revision they started with.

See [`../docs/import-guide.md`](../docs/import-guide.md) for prerequisites and detailed installation steps.
