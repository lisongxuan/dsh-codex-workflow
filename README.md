# DSH Codex × DeepSeek Multi-Agent Workflow

一套用于 **DeepSeek Harness (DSH)** 的多智能体工作流套件：Codex 作为 Lead 负责需求、拆解、审查、集成和最终验收；DeepSeek 子智能体作为 Worker 负责实现、测试和返工。

This repository packages the Agent presets, Host guard plugin, project instructions, configuration references, import guide and a smoke-test fixture used by this workflow. It does **not** redistribute DSH, Codex, the ACP adapter, or model credentials.

## 它能做什么

- **明确分工**：Codex Lead 只做编排、只读检查、审查与验收；DeepSeek Worker 在独立工作树里写代码和跑测试。
- **并行开发**：Lead 按任务需要主动启动多个 Worker 并行推进，不刻意压缩代理数量；主控自主判断 Worker 数量。每个 Worker 使用独立的工作树、分支和互不重叠的写范围。
- **共享调度**：开启 Agent Teams 后，任务板记录任务、依赖、所有权和状态。
- **持久验收**：`workflow_record` 把审查、返工和验收决定追加写入 `.agents/workflow/ledger.jsonl`，弥补 Agent Teams 不能保存结果正文和审查结论的缺口。
- **角色工具边界**：`codex-workflow-guard` 会从两个工作流模式中隐藏与角色无关的 DSH 宿主工具（SSH、阅读订阅列表、创建独立 ACP 会话）。
- **默认 Worker 强度**：`Codex 主控模式` 默认创建 `opencode-go / deepseek-v4.1-flash`、`reasoningEffort: high` 的 Worker；Lead 的工具仍保留显式模型/推理字段。
- **不新增编排器**：没有额外的 Python 控制面或独立模型 API；全部依赖 DSH 的 Agent Presets、`subagent`、Agent Teams、工作树和 ACP 适配器。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| [`bundles/dsh-codex-workflow-preset`](bundles/dsh-codex-workflow-preset) | 两个 Agent 模式：`Codex 主控模式` 与 `DSH 执行模式` |
| [`bundles/dsh-codex-workflow-guard`](bundles/dsh-codex-workflow-guard) | Host 插件：角色工具限制 + Lead 专用 `workflow_record` 台账 |
| [`templates/AGENTS.md`](templates/AGENTS.md) | 复制到目标项目根目录的角色化工作流规则 |
| [`config-snippets`](config-snippets) | ACP Agent、OpenCode Go Provider、子智能体模型设置的参考配置片段 |
| [`examples/parallel-test`](examples/parallel-test) | 三 Worker 并行开发/集成烟雾测试夹具与参考实现 |
| [`docs/import-guide.md`](docs/import-guide.md) | **在其他环境中导入的详细步骤** |
| [`docs/architecture.md`](docs/architecture.md) | 角色、工具边界、调度与持久化设计 |
| [`docs/operations.md`](docs/operations.md) | 日常使用、Agent Teams、返工、集成和故障处理 |
| [`docs/verification.md`](docs/verification.md) | 已验证内容、测试结论与已知限制 |

## 已验证环境

| 组件 | 测试版本 |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.2`（Web profile） |
| ACP 适配器 | `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2` |
| Codex ACP | `@agentclientprotocol/codex-acp@2.16.0`，内含 Codex CLI `0.177.4` |
| Codex 登录 | ChatGPT 登录（见 `codex login status`） |
| Worker 模型 | `opencode-go / deepseek-v4.1-flash` |
| Worker 默认推理强度 | `high` |
| `dsh-codex-workflow-preset` | `1.0.4` |
| `dsh-codex-workflow-guard` | `1.0.0` |

其他 DSH 版本、ACP 适配器版本或 Provider 名称可能需要调整配置；本仓库没有对它们做过回归测试。导入前建议先阅读 [兼容性与限制](#兼容性与限制)。

## 快速导入

完整步骤、命令和检查清单见 [`docs/import-guide.md`](docs/import-guide.md)。最短路径：

1. 准备 DSH `0.3.0-rc.2` Web profile，并确认 `opencode-go / deepseek-v4.1-flash` 可用。
2. 在 DSH 安装：
   - `@zaimokuza/dsh-acp-adapter`（版本与 DSH 匹配）
   - “变更请求与工作树”实验插件（工作树工具）
   - 本仓库的 `bundles/dsh-codex-workflow-guard` 与 `bundles/dsh-codex-workflow-preset`
3. 安装 Codex ACP Agent CLI，登录 ChatGPT，在 ACP 适配器中添加 Codex Agent。
4. 把 [`templates/AGENTS.md`](templates/AGENTS.md) 复制到目标项目根目录并提交。
5. 新建会话，先选模式 **Codex 主控模式**，再选 Codex 模型；按需开启 Agent Teams 并设置 DSH 权限。
6. 按 [`examples/parallel-test`](examples/parallel-test) 做一次烟雾测试，确认 Worker 默认是 DeepSeek V4.1 Flash + High，并确认 `workflow_record` 可用。

## 推荐使用方式

1. 用户给出目标与验收标准。
2. Lead 设计方案，决定任务拆分与并行度（独立工作流可多 Worker 并行，不刻意少用代理；主控自主判断数量）；可以用 Agent Teams 跟踪任务。
3. Lead 通过 DSH `subagent` 创建 Worker，**不使用 Codex 原生子代理**。Worker 在独立工作树中实现、测试并提交。
4. Worker 发现歧义、超出范围或阻塞时，通过 `send_message` 发送 `NEEDS_ADVICE` / `PLAN_CHANGE` / `BLOCKED`。
5. Lead 对实际文件和测试进行独立检查，使用 `workflow_record` 记录审查/返工/验收决定。
6. 需要返工时，Lead 将具体发现和验收标准发回同一个 Worker，然后重新审查。
7. 多个任务通过后，Lead 把已审查分支整合到目标分支并运行联合验证。
8. 只有在完成审查和联合验证后，Lead 才记录最终 `ACCEPTED`。

## 兼容性与限制

- **Codex 原生工具不受 DSH 插件控制**。角色边界依赖模式、AGENTS.md 和 Codex 会话权限；`codex-workflow-guard` 只能限制 DSH 工具。
- **守卫是显式名单**。安装其他 Host 插件后可能出现新的全局工具；需要把它们加入 `bundles/dsh-codex-workflow-guard/index.js` 的 `HOST_TOOL_DENY` 并重新加载。
- **Agent Teams 只负责任务调度**：原生状态为 `pending`、`in_progress`、`completed`，没有 `REVIEW` / `ACCEPTED` 字段，也不保存结果正文。`workflow_record` 保存 Lead 的审查/验收记录。
- **Codex 原生 shell 受 Codex 自身沙箱约束**。在 Auto review 等模式下，它可能无法写入共享 `.git` 元数据，因此不能直接执行 `git merge`。AGENTS 规则允许 Lead 明确授权一个可信 DSH Worker 执行本地集成合并，Lead 仍负责复核与验收。
- **Worker 默认 `high` 不是硬锁**：Lead 的工具仍暴露 `provider`/`model`/`reasoning_effort` 字段，可以显式覆盖；当前没有强制拒绝低于 high 的值的工具守卫。
- **Host 重启恢复**没有被验证。当前配置依赖本机 DSH session、Worker 工作树与 `.agents/workflow` 文件。
- **Provider 和模型名是配置依赖**：本工作流固定使用 `opencode-go / deepseek-v4.1-flash`；如果目标环境使用不同 Provider ID，需要修改模式 bundle 和相关设置。
- **测试证据经过筛选**：仓库不包含原始会话截图、认证文件或本机用户目录；验证结论见 [`docs/verification.md`](docs/verification.md)。

## 安全与隐私

- 不要把 API Key、`codex` 登录文件、DSH token、`auth.json` 或其他凭证提交到本仓库。
- 测试环境使用了 DSH `danger-full-access` 和 `approval: never` 的会话权限，以便并行 Worker 自动执行文件写入和测试。生产项目应采用符合自己风险模型的权限设置，并在隔离仓库/分支中先用烟雾测试验证。
- `.agents/workflow/ledger.jsonl` 可能包含项目路径、提交哈希、测试命令或审查细节。提交目标项目前先确认这些内容可以进入版本库。
- 守卫不是内核安全边界，不能替代 Codex/DSH 的权限设置和人工审查。

## 参考项目

- DeepSeek Harness：<https://github.com/deepseek-ai/deepseek-harness>
- DSH ACP Adapter：<https://github.com/zaimokuza-yoshiteru/dsh-acp-adapter>
- Codex ACP：<https://www.npmjs.com/package/@agentclientprotocol/codex-acp>
- OpenAI Codex：<https://github.com/openai/codex>

具体说明和排错步骤见 [`docs/import-guide.md`](docs/import-guide.md)、[`docs/operations.md`](docs/operations.md) 与 [`docs/verification.md`](docs/verification.md)。
