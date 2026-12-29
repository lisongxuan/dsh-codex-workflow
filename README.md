# DSH Codex / Qoder × DeepSeek 多智能体工作流

中文 | [English](README.en.md)

> 个人自用工作流，供参考。

我需要一个能通过浏览器远程访问的 AI 开发环境，并在同一个工作区里使用 DSH 和 Codex。这套工作流就是为这个需求搭起来的。

这套配置让 **Codex** 或 **Qoder CLI** 当主控（Lead）、**DeepSeek** 当执行者（Worker），一起在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）里完成开发任务。默认且已实测的是 Codex Lead + DeepSeek Worker；Qoder CLI 可作 Lead 或 Worker，目前是配置级支持，真实 ACP 握手尚未实测（见[版本与验证范围](#版本与验证范围)）。

- **Lead**：理解需求、拆分任务、检查代码、审查结果、集成和最终验收。
- **Worker**：在独立工作树里写代码、跑测试、提交改动。
- **DSH**：提供 Agent 模式、子代理、工作树、Agent Teams 任务板和会话权限。
- **ACP 适配器**：把 Codex 或 Qoder CLI 会话接进 DSH 的工作区。

实现上，这套工作流基于 DSH 原生能力，由两个本地 DSH 插件、一份工作流规则单一来源（生成到三个模式 persona）、一份项目约定模板、几份参考配置和两个生成脚本组成；DSH、Codex/Qoder CLI、ACP 适配器和模型凭据来自你的本机环境。

## 它能做什么

- **分工清楚**：Lead 负责协调、审查、集成和验收；Worker 负责实现和测试。
- **并行开发**：Lead 按需要创建多个 Worker，每个 Worker 使用独立工作树和各自的写入范围。
- **共享任务板**：开启 Agent Teams 后，Lead 和 Worker 可以共用任务、依赖和负责人。
- **审查留痕**：Lead 用 `workflow_record` 把审查、返工和验收结论追加写入 `.agents/workflow/ledger.jsonl`。
- **工具更聚焦**：`codex-workflow-guard` 按角色划分 DSH 工具范围，让工作流模式专注于自己的开发工作。
- **合适的 Worker 默认值**：Lead 创建 Worker 时默认使用 `opencode-go / deepseek-v4.1-flash`、推理强度 `high`。

## 整体架构

```mermaid
flowchart LR
  U["用户"] --> L["Codex / Qoder Lead<br/>ACP 会话 · 主控模式"]
  L -->|"DSH subagent"| W["DeepSeek Worker<br/>DSH 执行模式"]
  W -->|"在独立 worktree 实现、测试、提交"| G["Git 仓库"]
  L -->|"审查、集成、联合验证"| G
  L <-->|"team_task_*"| B["Agent Teams 任务板"]
  W <-->|"team_task_*"| B
  L -->|"workflow_record"| D[".agents/workflow/ledger.jsonl"]
  P["codex-workflow-guard<br/>Host 插件"] -.->|"按角色收窄 DSH 工具、提供 workflow_record"| L
  P -.->|"按角色收窄 DSH 工具"| W
  R["templates/workflow-rules<br/>通用 / Lead / Worker 规则单一来源"] -->|"生成"| M["三个 preset persona"]
  M -.-> L
  M -.-> W
  A["项目 AGENTS.md<br/>仅项目约定"] -.-> L
  A -.-> W
```

各部分对应实现：

- **模式包 `dsh-codex-workflow-preset`**：提供三个 Agent 模式。`codex-dsh-lead`（**Codex 主控模式**）给 Codex Lead；`acp-dsh-lead`（**ACP 主控模式**）给 Qoder CLI 等 ACP Lead，DSH 工具边界与前者相同；`dsh-worker`（**DSH 执行模式**）给 Worker。Lead 通过 `subagent` 创建 Worker 时默认使用后者。三个模式的 persona 已内置由单一来源生成的通用 / Lead / Worker 工作流规则。
- **守卫插件 `dsh-codex-workflow-guard`**：按角色收窄 DSH 工具范围；两个 Lead 模式都可用 `workflow_record`，用来把审查和验收结论写入 `.agents/workflow/ledger.jsonl`。
- **规则单一来源 `templates/workflow-rules/{common,lead,worker}.md`**：只在这里维护通用、Lead 和 Worker 工作流规则；`scripts/render-workflow-personas.mjs` 把它们和角色说明生成到三个 preset persona（`cordis.patch.yml`），并生成旧版兼容模板 `templates/AGENTS.compat.md`。`--check` 用于防漂移，同时拒绝 persona 中的 `{{` 插值语法（DSH 的 persona 前缀会严格解析 `{{...}}` 提示词变量，未知或格式错误会令提示词组装失败）。
- **项目约定模板 `templates/AGENTS.md`**：复制到目标项目根目录，只写项目自己的构建、测试、代码风格、文件所有权等约定；它不再定义 Lead/Worker 角色，也不能覆盖系统、开发者、用户指令或系统安全要求。仍在使用 1.1.0 及更早 preset 的项目请用 `templates/AGENTS.compat.md` 兼容模板，升级 preset 后再迁移。
- **Agent Teams**：DSH 内置任务板，用来跟踪任务、依赖和负责人；审查结论由 Lead 用 `workflow_record` 记录。
- **工作树**：来自 DSH 的“变更请求与工作树”实验插件；Worker 在独立工作树中开发，Lead 按分支和提交审查、集成。

Lead 的模型和推理强度由会话中的模型设置决定。Codex 与 Qoder CLI 都通过 ACP 适配器接入；Qoder 的 provider 路由是 `acp-qoder`，模型 id 从 DSH 模型选择器或 `qoder --list-models` 取得，不写死在仓库里。

## 一次任务怎么走

```mermaid
sequenceDiagram
  actor U as 用户
  participant L as Codex / Qoder Lead
  participant W as DeepSeek Worker
  participant G as Git 仓库
  U->>L: 目标与验收标准
  L->>W: 用 subagent 派发任务（独立 worktree）
  W->>G: 实现、测试、本地提交
  opt 需要决策
    W->>L: NEEDS_ADVICE / PLAN_CHANGE / BLOCKED
    L-->>W: 给出决定
  end
  W-->>L: 结构化完成报告
  L->>G: 检查实际代码并独立运行测试
  L->>L: 用 workflow_record 记录审查结论
  opt 需要返工
    L->>W: 发回具体问题和验收标准
    W->>G: 修复、补测试、提交
    W-->>L: 新的完成报告
  end
  L->>G: 合并已审查提交，运行联合测试
  L->>L: 用 workflow_record 记录 ACCEPTED
  L-->>U: 汇报结果
```

要点：

- Worker 的最终回答会由 DSH 作为完成通知交给 Lead；`send_message` 用于 `NEEDS_ADVICE` / `PLAN_CHANGE` / `BLOCKED` 或审查反馈，完成报告直接放在最终回答里。
- Lead 检查实际文件、diff 和测试结果；返工时优先发回同一个 Worker。
- 多个任务时，可以用 Agent Teams 跟踪进度；任务 ID 由 `team_task_create` 生成（如 `task-1`）。
- 合并前确认提交就是被审查的那一个；最终验收要在合并后的代码上做。

## 仓库内容

| 路径 | 内容 |
| --- | --- |
| [`bundles/dsh-codex-workflow-preset`](bundles/dsh-codex-workflow-preset) | 三个 Agent 模式：`Codex 主控模式`、`ACP 主控模式` 与 `DSH 执行模式` |
| [`bundles/dsh-codex-workflow-guard`](bundles/dsh-codex-workflow-guard) | Host 插件：按角色收窄工具范围 + 两个 Lead 模式可用的 `workflow_record` |
| [`bundles/dsh-codex-workflow-guard/docs/DETAIL.md`](bundles/dsh-codex-workflow-guard/docs/DETAIL.md) | 守卫插件的详细说明 |
| [`templates/workflow-rules`](templates/workflow-rules) | 通用 / Lead / Worker 工作流规则的单一来源 |
| [`templates/AGENTS.md`](templates/AGENTS.md) | 复制到目标项目根目录的项目约定模板（不含角色规则） |
| [`templates/AGENTS.compat.md`](templates/AGENTS.compat.md) | preset ≤1.1.0 使用的兼容模板（由规则单一来源生成） |
| [`config-snippets`](config-snippets) | Codex/Qoder ACP Agent、`opencode-go` Provider、子智能体模型设置的参考片段 |
| [`scripts/render-workflow-personas.mjs`](scripts/render-workflow-personas.mjs) | 生成三个 preset persona 与兼容模板；`--check` 检查漂移与 `{{` 插值 |
| [`scripts/render-qoder-subagent-settings.mjs`](scripts/render-qoder-subagent-settings.mjs) | 按真实 Qoder 模型 id 生成子智能体 `allowedModels` 片段 |
| [`examples/parallel-test`](examples/parallel-test) | 三 Worker 并行开发/集成的烟雾测试夹具 |
| [`docs/import-guide.md`](docs/import-guide.md) | 跨环境导入的详细步骤和排错 |
| [`docs/qoder-guide.md`](docs/qoder-guide.md) | Qoder CLI 的安装登录、模型、权限与验证范围 |
| [`docs/architecture.md`](docs/architecture.md) | 架构与设计说明 |
| [`docs/operations.md`](docs/operations.md) | 日常使用、返工、集成和排错 |
| [`docs/verification.md`](docs/verification.md) | 测试记录和已知限制 |

## 版本与验证范围

| 组件 | 版本 / 验证状态 |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.2`（Web profile） |
| ACP 适配器 | `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2` |
| Codex ACP | `@agentclientprotocol/codex-acp@2.16.0`（内含 Codex CLI `0.177.4`） |
| Codex 登录 | ChatGPT 登录 |
| Qoder CLI | 配置级支持（未安装、未实测）：静态核查 `@qoder-ai/qodercli@1.2.7`；适配器目录快照为 `1.1.112` |
| Worker 模型 | `opencode-go / deepseek-v4.1-flash` |
| Worker 默认推理强度 | `high` |
| `dsh-codex-workflow-preset` | `1.2.0` |
| `dsh-codex-workflow-guard` | `1.1.0` |

本次 `1.2.0` 的规则拆分、生成与检查已在本地运行生成器 `--check` 和单元测试验证；**没有**在运行中的 DSH 上重新加载插件并新开会话实测生成后的 persona。已有运行时验证记录来自 1.1.0 及更早版本；更新后用 [`examples/parallel-test`](examples/parallel-test/README.md) 重跑烟雾测试，详见 [`docs/verification.md`](docs/verification.md)。

## 快速开始

完整步骤、命令和检查清单见 [`docs/import-guide.md`](docs/import-guide.md)。最短路径：

1. 准备 DSH `0.3.0-rc.2` Web profile，确认 `opencode-go / deepseek-v4.1-flash` 能正常返回。
2. 在 DSH 安装 ACP 适配器，启用“变更请求与工作树”实验插件，再安装本仓库的两个本地 bundle：[`dsh-codex-workflow-guard`](bundles/dsh-codex-workflow-guard) 和 [`dsh-codex-workflow-preset`](bundles/dsh-codex-workflow-preset)。
3. 安装 `codex-acp`，登录 ChatGPT，在 ACP 适配器里添加 Codex Agent。
4. 把 [`templates/AGENTS.md`](templates/AGENTS.md) 作为目标项目的 `AGENTS.md` 模板，填写项目自己的构建/测试/布局/所有权约定并提交；Lead/Worker 工作流规则已在模式 persona 中，不需要再抄进项目文件。（若暂时仍使用 preset ≤1.1.0，改用 `templates/AGENTS.compat.md`，升级 preset 后再迁移。）
5. 新建会话：先选 **Codex 主控模式**，再选 Codex 模型；做烟雾测试时开启 Agent Teams。Worker 默认使用 DeepSeek V4.1 Flash + High。
6. 按 [`examples/parallel-test`](examples/parallel-test/README.md) 跑一次烟雾测试，预期看到 `ACCEPTANCE_OK`。

### 可选：使用 Qoder CLI

安装 Qoder CLI 并 `qoder login`，在 ACP 适配器添加 `qoder` profile（`args: ["--acp"]`）。**作 Lead**：新建会话先选 **ACP 主控模式**，再选 `acp-qoder` 下 Qoder 公布的模型；**作 Worker**：用 `scripts/render-qoder-subagent-settings.mjs --model <真实模型key>` 生成 `allowedModels`，再由 Lead 用 `subagent` 显式指定 `provider: acp-qoder` 和模型。

安装配置、模型发现、后台权限和验证范围集中在 [`docs/qoder-guide.md`](docs/qoder-guide.md)。

> **切换顺序**：先选 DSH 模式，再选 ACP 模型（Codex 或 Qoder）。在标准模式下先预选 Codex ACP 的 Agent access mode，再切到自定义模式时，可能报 `ACP_CONFIG_UNSUPPORTED`。

## 限制与注意

- **守卫的范围是 DSH 工具。** Codex/Qoder CLI 自带的 shell、文件工具和原生子代理由该 CLI 自身权限控制；新增的 Host 工具需要手动加进名单，Qoder 的只读与权限边界见 [`docs/qoder-guide.md`](docs/qoder-guide.md)。
- **版本、Provider 和模型按环境配置。** 默认使用 `opencode-go / deepseek-v4.1-flash`，其他版本或名称需要相应调整；Qoder 模型 key 随账号变化，从实际模型列表选择。测试记录和已知限制见 [`docs/verification.md`](docs/verification.md)。
- **项目规则不能覆盖系统安全要求。** `AGENTS.md` 只是项目约定；它与系统、开发者、用户指令或系统安全要求冲突时，必须遵循更高优先级指令并报告冲突。
- **权限与凭据自己管理。** 按自己的风险模型设置权限；API Key、登录文件等凭证保留在本机。

## 参考项目

- DeepSeek Harness：<https://github.com/deepseek-ai/deepseek-harness>
- DSH ACP Adapter：<https://github.com/zaimokuza-yoshiteru/dsh-acp-adapter>
- Codex ACP：<https://www.npmjs.com/package/@agentclientprotocol/codex-acp>
- OpenAI Codex：<https://github.com/openai/codex>
- Qoder CLI：<https://docs.qoder.com/zh/cli/acp>

## 许可协议

本项目采用 [MIT License](LICENSE)。
