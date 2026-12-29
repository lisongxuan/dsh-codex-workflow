# DSH Codex / Qoder × DeepSeek Multi-Agent Workflow

[中文](README.md) | English

> A personal workflow, shared for reference.

I need an AI development environment I can access remotely from a browser, using DSH and Codex in the same workspace. This workflow is built for that need.

This setup lets **Codex** or **Qoder CLI** act as the Lead and **DeepSeek** act as the Worker on development tasks inside [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). The default and tested path is Codex Lead + DeepSeek Worker; Qoder CLI can act as Lead or Worker and is currently config-level support, without a real ACP handshake test (see [Versions and verification scope](#versions-and-verification-scope)).

- **Lead**: understands the goal, splits the work, inspects code, reviews results, integrates and gives final acceptance.
- **Worker**: writes code, runs tests and commits changes in a separate worktree.
- **DSH**: provides agent modes, subagents, worktrees, the Agent Teams board and session permissions.
- **ACP adapter**: connects the Codex or Qoder CLI session to the DSH workspace.

It builds on DSH's native capabilities and consists of two local DSH plugins, one single source for the workflow rules (generated into the three mode personas), one project-conventions template, a few reference configs and two generator scripts; DSH, Codex/Qoder CLI, the ACP adapter and model credentials come from your local environment.

> The detailed docs under `docs/` are in Chinese.

## What it does

- **Clear roles**: the Lead coordinates, reviews, integrates and accepts; Workers implement and test.
- **Parallel work**: the Lead creates as many Workers as the task needs, each in its own worktree with its own write scope.
- **Shared task board**: with Agent Teams enabled, Lead and Workers share tasks, dependencies and owners.
- **Review trail**: the Lead uses `workflow_record` to append review, rework and acceptance decisions to `.agents/workflow/ledger.jsonl`.
- **Focused tooling**: `codex-workflow-guard` scopes DSH tools by role so each workflow mode stays focused on its own development work.
- **Sensible Worker defaults**: by default the Lead creates Workers on `opencode-go / deepseek-v4.1-flash` with reasoning effort `high`.

## Architecture

```mermaid
flowchart LR
  U["User"] --> L["Codex / Qoder Lead<br/>ACP session · lead mode"]
  L -->|"DSH subagent"| W["DeepSeek Worker<br/>DSH 执行模式"]
  W -->|"Implement, test, commit in a separate worktree"| G["Git repository"]
  L -->|"Review, integrate, combined verification"| G
  L <-->|"team_task_*"| B["Agent Teams board"]
  W <-->|"team_task_*"| B
  L -->|"workflow_record"| D[".agents/workflow/ledger.jsonl"]
  P["codex-workflow-guard<br/>Host plugin"] -.->|"Scope DSH tools by role; provide workflow_record"| L
  P -.->|"Scope DSH tools by role"| W
  R["templates/workflow-rules<br/>Single source: common / Lead / Worker rules"] -->|"generate"| M["Three preset personas"]
  M -.-> L
  M -.-> W
  A["Project AGENTS.md<br/>Project conventions only"] -.-> L
  A -.-> W
```

The parts map to the implementation:

- **Modes: `dsh-codex-workflow-preset`**: provides three agent modes. `codex-dsh-lead` (**Codex 主控模式**) is for a Codex Lead; `acp-dsh-lead` (**ACP 主控模式**) is for an ACP CLI Lead such as Qoder CLI, with the same DSH tool boundary; `dsh-worker` (**DSH 执行模式**) is for Workers. When the Lead creates a Worker with `subagent`, it uses the worker mode by default. All three mode personas embed the common / Lead / Worker workflow rules generated from the single source.
- **Guard: `dsh-codex-workflow-guard`**: scopes DSH tools by role and gives both Lead modes `workflow_record` for writing review and acceptance decisions to `.agents/workflow/ledger.jsonl`.
- **Single rule source: `templates/workflow-rules/{common,lead,worker}.md`**: maintain the common, Lead and Worker workflow rules only here. `scripts/render-workflow-personas.mjs` generates them plus role framing into the three preset personas (`cordis.patch.yml`) and generates the legacy compatibility template `templates/AGENTS.compat.md`. `--check` guards against drift and rejects `{{` interpolation syntax in personas (DSH persona prefixes resolve `{{...}}` prompt variables strictly; unknown or malformed groups fail prompt assembly).
- **Project-conventions template: `templates/AGENTS.md`**: copy it to the target project root for the project's own build, test, code style, file-ownership and review conventions only. It no longer defines Lead/Worker roles and cannot override system, developer or user instructions or system safety requirements. Projects still on preset 1.1.0 or earlier should use the `templates/AGENTS.compat.md` compatibility template until the preset is upgraded.
- **Agent Teams**: the built-in DSH task board for tasks, dependencies and owners; the Lead records review decisions with `workflow_record`.
- **Worktrees**: provided by DSH's experimental "变更请求与工作树" plugin; Workers develop in separate worktrees, and the Lead reviews and integrates by branch and commit.

The Lead's model and reasoning effort come from the session's model settings. Codex and Qoder CLI both connect through the ACP adapter; Qoder's provider route is `acp-qoder`, and its model ids come from the DSH model picker or `qoder --list-models`, not from hard-coded values in this repository.

## How a task runs

```mermaid
sequenceDiagram
  actor U as User
  participant L as Codex / Qoder Lead
  participant W as DeepSeek Worker
  participant G as Git repository
  U->>L: Goal and acceptance criteria
  L->>W: Dispatch with subagent (separate worktree)
  W->>G: Implement, test, local commit
  opt Decision needed
    W->>L: NEEDS_ADVICE / PLAN_CHANGE / BLOCKED
    L-->>W: Decision
  end
  W-->>L: Structured completion report
  L->>G: Inspect actual code and run tests independently
  L->>L: Record review with workflow_record
  opt Rework needed
    L->>W: Send back concrete findings and acceptance criteria
    W->>G: Fix, add tests, commit
    W-->>L: New completion report
  end
  L->>G: Merge reviewed commits and run combined tests
  L->>L: Record ACCEPTED with workflow_record
  L-->>U: Report the result
```

Key points:

- DSH delivers the Worker's final answer to the Lead as a completion notice; use `send_message` for NEEDS_ADVICE, PLAN_CHANGE, BLOCKED or review feedback, and put the completion report in the final answer.
- The Lead reviews the actual files, diff and test results; rework goes back to the same Worker where possible.
- For multiple tasks, Agent Teams can track progress; task IDs are generated by `team_task_create` (for example `task-1`).
- Before merging, confirm the commit is the one that was reviewed; final acceptance must run on the merged code.

## Repository contents

| Path | Contents |
| --- | --- |
| [`bundles/dsh-codex-workflow-preset`](bundles/dsh-codex-workflow-preset) | Three agent modes: `Codex 主控模式`, `ACP 主控模式` and `DSH 执行模式` |
| [`bundles/dsh-codex-workflow-guard`](bundles/dsh-codex-workflow-guard) | Host plugin: role-based tool scoping + `workflow_record` for both Lead modes |
| [`bundles/dsh-codex-workflow-guard/docs/DETAIL.md`](bundles/dsh-codex-workflow-guard/docs/DETAIL.md) | Details of the guard plugin |
| [`templates/workflow-rules`](templates/workflow-rules) | Single source for the common / Lead / Worker workflow rules |
| [`templates/AGENTS.md`](templates/AGENTS.md) | Project-conventions template to copy into the target project root (no role rules) |
| [`templates/AGENTS.compat.md`](templates/AGENTS.compat.md) | Compatibility template for presets ≤1.1.0 (generated from the rule source) |
| [`config-snippets`](config-snippets) | Reference snippets for Codex/Qoder ACP agents, the `opencode-go` provider and subagent model settings |
| [`scripts/render-workflow-personas.mjs`](scripts/render-workflow-personas.mjs) | Generates the three preset personas and compatibility template; `--check` verifies drift and `{{` interpolation |
| [`scripts/render-qoder-subagent-settings.mjs`](scripts/render-qoder-subagent-settings.mjs) | Generates the `allowedModels` fragment from a real Qoder model id |
| [`examples/parallel-test`](examples/parallel-test) | Smoke-test fixture for three Workers building and integrating in parallel |
| [`docs/import-guide.md`](docs/import-guide.md) | Detailed import steps and troubleshooting |
| [`docs/qoder-guide.md`](docs/qoder-guide.md) | Qoder CLI setup, login, models, permissions and verification scope (Chinese) |
| [`docs/architecture.md`](docs/architecture.md) | Architecture and design notes |
| [`docs/operations.md`](docs/operations.md) | Daily use, rework, integration and troubleshooting |
| [`docs/verification.md`](docs/verification.md) | Test records and known limitations |

## Versions and verification scope

| Component | Version / verification status |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.2` (Web profile) |
| ACP adapter | `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2` |
| Codex ACP | `@agentclientprotocol/codex-acp@2.16.0` (bundles Codex CLI `0.177.4`) |
| Codex login | ChatGPT login |
| Qoder CLI | Config-level support (not installed/tested): static check of `@qoder-ai/qodercli@1.2.7`; adapter catalog snapshot lists `1.1.112` |
| Worker model | `opencode-go / deepseek-v4.1-flash` |
| Worker default reasoning effort | `high` |
| `dsh-codex-workflow-preset` | `1.2.0` |
| `dsh-codex-workflow-guard` | `1.1.0` |

The rule split, generation and checks in `1.2.0` were verified locally with the generator's `--check` and the unit test suites; **no** live DSH plugin reload or new-session test was run for the generated personas. Existing runtime verification records come from 1.1.0 and earlier; rerun the smoke test in [`examples/parallel-test`](examples/parallel-test/README.md) after updating. See [`docs/verification.md`](docs/verification.md) (Chinese).

## Quick start

Full steps, commands and a checklist are in [`docs/import-guide.md`](docs/import-guide.md). The shortest path:

1. Prepare a DSH `0.3.0-rc.2` Web profile and confirm `opencode-go / deepseek-v4.1-flash` responds normally.
2. In DSH, install the ACP adapter, enable the experimental "变更请求与工作树" plugin, then install the two local bundles from this repository: [`dsh-codex-workflow-guard`](bundles/dsh-codex-workflow-guard) and [`dsh-codex-workflow-preset`](bundles/dsh-codex-workflow-preset).
3. Install `codex-acp`, log in to ChatGPT and add the Codex Agent in the ACP adapter.
4. Use [`templates/AGENTS.md`](templates/AGENTS.md) as the target project's `AGENTS.md` template: fill in the project's own build/test/layout/ownership conventions and commit it. Lead/Worker workflow rules already ship in the mode personas and do not need to be copied into the project file. (If the installed preset is still ≤1.1.0, use `templates/AGENTS.compat.md` and migrate after upgrading the preset.)
5. Create a new session: choose **Codex 主控模式** first, then a Codex model; enable Agent Teams for the smoke test. Workers default to DeepSeek V4.1 Flash + High.
6. Follow [`examples/parallel-test`](examples/parallel-test/README.md) to run a smoke test; expect `ACCEPTANCE_OK`.

### Optional: use Qoder CLI

Install Qoder CLI, run `qoder login`, and add a `qoder` profile to the ACP adapter (`args: ["--acp"]`). **As Lead**: pick **ACP 主控模式** first in a new session, then a Qoder model advertised under `acp-qoder`. **As Worker**: generate the `allowedModels` fragment with `scripts/render-qoder-subagent-settings.mjs --model <real-model-key>`, then have the Lead pass `provider: acp-qoder` and the model explicitly to `subagent`.

Setup, login, model discovery, background permissions and verification scope are consolidated in [`docs/qoder-guide.md`](docs/qoder-guide.md) (Chinese).

> **Switching order**: pick the DSH mode first, then the ACP model (Codex or Qoder). Preselecting the Codex ACP Agent access mode in standard mode and then switching to a custom DSH mode can produce `ACP_CONFIG_UNSUPPORTED`.

## Limitations and notes

- **The guard's scope is DSH tools.** Codex/Qoder CLI's own shell, file tools and native subagents follow that CLI's own permissions; new Host tools need to be added to the deny list manually. See the [Qoder guide](docs/qoder-guide.md) for Qoder's read-only and permission boundaries.
- **Versions, provider and models depend on the environment.** The default is `opencode-go / deepseek-v4.1-flash`; other versions or names need matching adjustments. Qoder model keys vary by account, so pick from the actual model list. See [`docs/verification.md`](docs/verification.md) for test records and known limitations.
- **Project rules cannot override system safety requirements.** `AGENTS.md` contains project conventions only; when it conflicts with system, developer or user instructions or system safety requirements, follow the higher-priority instruction and report the conflict.
- **Permissions and credentials are yours to manage.** Set permissions to match your risk model; keep API keys, login files and other credentials on your machine.

## Reference projects

- DeepSeek Harness: <https://github.com/deepseek-ai/deepseek-harness>
- DSH ACP Adapter: <https://github.com/zaimokuza-yoshiteru/dsh-acp-adapter>
- Codex ACP: <https://www.npmjs.com/package/@agentclientprotocol/codex-acp>
- OpenAI Codex: <https://github.com/openai/codex>
- Qoder CLI: <https://docs.qoder.com/zh/cli/acp>

## License

This project is licensed under the [MIT License](LICENSE).
