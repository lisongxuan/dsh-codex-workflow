# 架构与设计

## 目标

这套工作流面向**由 ACP CLI 主代理主导、由 DeepSeek Worker 执行**的开发任务。默认且已实测的主代理是 **Codex**，也可以用 **Qoder CLI** 作为主代理或子代理（配置级支持，见 [`verification.md`](verification.md)）。目标是把以下职责分开：

- Lead：理解需求、拆分任务、定义验收标准、审查实际产物、决定返工、集成与最终验收。
- Worker：在独立工作树中完成实现、运行测试、提交可审查的变更。
- DSH：提供 Agent Preset、工具注册表、工作树、子代理消息/完成通知、Agent Teams 和持久会话。
- ACP 适配器：让 Codex 或 Qoder CLI 等 ACP 客户端通过 DSH 的工具桥参与同一个工程工作区。

设计上不新增独立的 Python 控制面，也不另起一套模型 API。流程由 DSH 原生能力、三个菜单模式和少量项目规则组成。

## 组件

```mermaid
flowchart LR
  U["用户"] --> L["Lead\nCodex/Qoder ACP + 主控模式"]
  L -->|"DSH subagent"| W["DeepSeek Worker\nDSH 执行模式"]
  W -->|"独立 worktree + 提交"| G["Git 仓库"]
  L -->|"team_task_*"| B["Agent Teams 任务板"]
  W -->|"team_task_*"| B
  L -->|"workflow_record"| D[".agents/workflow/ledger.jsonl"]
  X["dsh-codex-workflow-guard\nHost 插件"] -. "角色工具限制 / 台账工具" .-> L
  X -. "隐藏宿主工具 / 隐藏台账工具" .-> W
  G -->|"Lead 审查 + 联合测试"| L
```

### `dsh-codex-workflow-preset`

`cordis.patch.yml` 声明三个 Agent Preset：

| Preset id | 显示名 | 角色 | 主要工具 |
| --- | --- | --- | --- |
| `codex-dsh-lead` | Codex 主控模式 | Lead | 只读文件/搜索、`subagent`、`send_message`、`list_agents`、`wait_agent`、`workflow_record`；Team 开启时加 `team_task_*` |
| `acp-dsh-lead` | ACP 主控模式 | Lead（Qoder CLI 等 ACP 客户端） | 与 `codex-dsh-lead` 相同的 DSH 工具边界 |
| `dsh-worker` | DSH 执行模式 | Worker | 文件读写/编辑、bash/pwsh（按平台）、搜索、后台 job、todo、`send_message`、`list_agents`、`wait_agent`；Team 开启时加 `team_task_*` |

Lead 模式通过 `tool-subagent` 使用 `spawn` provider，默认子预设是 `dsh-worker`。当前默认子代理模型配置：

```yaml
agentOptions:
  provider: opencode-go
  model: deepseek-v4.1-flash
  reasoningEffort: high
```

`modelSelection: true` 与 `modelDiscovery: true` 保留，因此 Lead 的工具可以暴露 `provider` / `model` / `reasoning_effort`。当前规则中没有要求 Lead 必须为 Worker 设置特定推理强度的指示；Worker 的默认值为 high。

Lead 自身使用哪个 ACP 模型以及什么推理强度，是该会话的模型选择，不由这个 Agent Preset 固定。Codex 与 Qoder CLI 都通过 ACP 适配器接入：Qoder 的 profile id 为 `qoder`，对应 DSH provider `acp-qoder`；模型 key 从 DSH 模型选择器或 `qoder --list-models` 取得。详见 [`qoder-guide.md`](qoder-guide.md)。

同一套 Lead 模式也可以让 Lead 用 `subagent` 把 Worker 派到 ACP CLI 路由上（例如 Qoder CLI）。这需要 Host 的“子智能体模型选择设置”允许 `acp-qoder` 与对应真实模型 key，Lead 用 `list_subagent_models` 确认后显式传 `provider` 和 `model`。默认 Worker 仍使用下面的 DeepSeek 路由。

### `dsh-codex-workflow-guard`

这是一个 Host 插件，主要做两件事：

1. 在 Agent 创建、模式切换和插件加载时，对指定 preset 应用 `ctx.tools.restrict({ deny: [...] })`。
2. 注册 Lead-only 工具 `workflow_record`，把审查/验收记录追加到工作区的 `.agents/workflow/ledger.jsonl`。

当前边界（`dsh-codex-workflow-guard` 1.1.0）：

- `codex-dsh-lead`、`acp-dsh-lead`：隐藏 `ssh_*`、`reading_*`、`create_agent_session`。
- `dsh-worker`：隐藏上述宿主工具，以及 `workflow_record`。
- 其他 preset：只隐藏 `workflow_record`。

守卫的拒绝名单是**显式列表**，不是通配规则。DSH 工具注册表之外的 Codex/Qoder 原生工具、shell 和原生子代理不受它控制；Qoder 没有 ACP 只读/Plan 模式，其只读与后台权限边界见 [`qoder-guide.md`](qoder-guide.md)。

`workflow_record` 使用当前 Session 的 sandbox policy 写入固定项目路径。它在工作区外的解析会被拒绝；只读权限下写入会被 sandbox 拒绝。它提供：

- `task_id`
- `verdict`：`ACCEPTED` / `REWORK_REQUIRED` / `REJECTED` / `INFO`
- `summary`
- 可选 `evidence`

## 调度与持久化

### Agent Teams

开启后，Lead 和 Worker 共享任务板。原生能力包括：

- 任务创建、列表、读取、更新；
- 任务 ID 自动生成（`task-1`、`task-2`……）；
- `pending` → `in_progress` → `completed`；
- `blocked_by` 依赖、负责人、`reopen`、删除等。

限制：

- 没有内置 `REVIEW` / `ACCEPTED` / `REWORK` 状态，也没有结果正文字段；
- 重开一个已完成任务不会级联影响依赖它的任务；
- 任务板适合调度，不是完整的审查/验收数据库。

因此本工作流把**调度状态**留在任务板，把**Lead 审查决定和证据**写入 `workflow_record` 台账。没有另行复制一套完整的 `TASKS.json`。

### 工作树

Worker 写代码时在独立工作树中工作，分支名通常与工作树名一致。Lead 审查时检查正确的 worktree 和 commit，而不是只看 Worker 的完成报告。

提交/合并规则：

- Worker 只在任务授权时创建本地提交；
- 禁止 push、修改受保护分支、删除工作树，除非有明确授权；
- Lead 决定合并哪条已审查分支并运行组合测试；
- 如果 Lead CLI 原生 shell 的沙箱不能写 `.git`（已实测为 Codex 默认沙箱的情况），Lead 可以明确授权可信 Worker 执行本地集成合并；最终验收仍由 Lead 做。

## 消息与报告

- Worker 的最终回答会由 DSH 作为完成通知发给 Lead；不要在 `send_message` 中重复发送同一份完成报告。
- `send_message` 用于 `NEEDS_ADVICE`、`PLAN_CHANGE`、`BLOCKED` 或额外的审查反馈。
- Worker 报告包含任务 ID、工作树、分支、基准/结果提交、修改文件、验证命令和实际结果。
- 任务记住 `task_id` 由 Host 生成；不要假设可以自定义 ID。

## 为什么不使用内置“聊天模式”

DSH 的内置聊天模式不能读写文件或执行命令，不足以承载“Lead 与 Worker 协同完成代码”的工作流。本方案使用 Agent Preset（模式）承载角色和工具边界，用 `AGENTS.md` 承载行为规则。

## Token 与上下文

`AGENTS.md` 提供提示词级的软目标，例如 Lead 任务分配 300–800 tokens、Worker 完成报告 200–500 tokens 等。没有程序化 token 预算或强制截断；实际成本仍取决于模型、任务规模和会话长度。

## 设计边界

- Worktree 集成和 Agent Teams 的行为以 DSH `0.3.0-rc.2` 为准。
- `workflow_record` 是 Lead 主动调用的记录动作，不是自动审计；Lead 必须用它记录关键决定。
- 守卫只能减少 DSH 工具的可见范围，不能阻止 Codex 或 Qoder CLI 用其自带 shell/文件工具执行操作，也不能替代系统级沙箱。
- 跨 Host 重启的会话恢复、真实大型项目和长期运行没有在目标测试中验证。
- Qoder CLI 仅完成配置级支持和文档/静态检查；本仓库未在安装 Qoder CLI 的环境实测 ACP 握手、工具可见性或完整工作流，见 [`verification.md`](verification.md)。
