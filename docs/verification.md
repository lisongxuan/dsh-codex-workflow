# 验证记录与已知限制

本仓库的组件来自一个在 DSH `0.3.0-rc.2` 上实际搭建并验证过的工作流。原始测试会话、截图和日志包含本机目录、会话 ID 和其他个人工作区信息，因此没有复制进本仓库；这里汇总测试结论、发现的限制和最终版本状态。

## 已验证的内容

### 角色模式与工具边界

- `Codex 主控模式` 可由 Codex ACP 会话使用；阅读/搜索/子代理/等待/台账工具可用，DSH 侧 write/edit/apply_patch/bash 被禁用。
- `DSH 执行模式` 提供文件、终端、搜索、todo、后台 job、消息和工作树工具，**不提供** `subagent` 或 `workflow_record`。
- `codex-workflow-guard` 在 Lead/Worker 模式下隐藏 `ssh_*`、`reading_*`、`create_agent_session`；Worker 额外隐藏 `workflow_record`。
- 通过实际 Codex ACP 会话确认：桥接后的 Lead 工具表包含 `workflow_record` 和 Agent Teams 工具，不包含被隐藏的宿主工具。
- Worker 工具表包含实现、测试和提交所需的文件/终端/搜索/todo/团队任务工具（测试中为 21 项），没有出现任务所需工具缺失。

### 主动咨询（Test 2）

- Lead 创建 DSH Worker；Worker 在实现中遇到需求定义不完整时，通过 `send_message` 发送 `NEEDS_ADVICE`。
- Lead 在 `wait_agent` 返回后给出决定，Worker 在同一子会话中继续完成实现和测试。
- Lead 通过 DSH 文件工具检查实际文件；Worker 的完成报告由完成通知送达。
- 这次测试还暴露了通知/消息到达顺序问题，后续版本调整了报告通道：Worker 使用最终回答提交结构化报告，不再在 `send_message` 中重复同一报告。

### 独立审查与返工（Test 3）

- 一个 Worker 的初始实现与测试通过常规测试后，Lead 用 DSH 文件工具检查实际代码和测试，发现类型保护与回归测试不足。
- Lead 通过 `send_message` 将第二阶段要求发回同一个 Worker；Worker 在同一工作树/会话中修复并补充了 bool、浮点、`None`、字符串等回归测试。
- Lead 使用自己的原生 shell 独立重跑了 7 项测试并给出 `ACCEPTED`。
- 发现：模型审查可能包含事实性误判（曾把本已返回 False 的输入说成错误接受），因此“独立审查”仍应结合真实运行结果和人工判断。

### Agent Teams 任务板（Test 4）

- `team_task_create/list/get/update` 可以跨 Lead 与 Worker 共享；任务 ID 自动生成（`task-1` 等）。
- 依赖会阻止未就绪任务被 `claim`；完成/reopen 可用；reopen 会清除负责人。
- 原生状态只有 `pending` / `in_progress` / `completed`；没有 `REVIEW` / `ACCEPTED` 状态或结果正文字段。重开任务不会级联修改依赖任务。
- 测试中模型曾误把缺少 `subagent_fork`、以及任务 ID 自动生成当作阻塞条件，额外产生了调用；`AGENTS.md` 已记录这些事实。

### 三 Worker 并行实现与集成（Test 5）

- 三个 DSH Worker 并行实现独立的 Python 模块与测试，各自在独立工作树中提交。
- Lead 逐项检查实际文件并在各工作树独立运行测试，通过 `workflow_record` 记录 `ACCEPTED`。
- 测试夹具自身曾含有一个均值断言错误，Lead 发现并拒绝擅自修改夹具；操作方修正后继续。这验证了“Lead 独立审查”的价值。
- 由于 Codex 原生 shell 在默认沙箱下无法写 `.git`，Lead 不能直接执行合并；按 AGENTS 的集成例外，Lead 明确授权一个可信 DSH Worker 执行本地合并和联合测试。合并后三个 unittest 共 15 + 12 + 7 项通过，联合验收脚本输出 `ACCEPTANCE_OK`。
- 最终 Lead 记录了 `ACCEPTED`，并检查了 main 上的实际文件与提交。
- 这是测试用例，不是对所有项目的性能/正确性保证；大型真实项目仍待验证。

### 子代理默认推理强度

- 当前 `dsh-codex-workflow-preset`（1.0.4）将 Lead 的 `tool-subagent.config.agentOptions` 固定为 `opencode-go / deepseek-v4.1-flash`、`reasoningEffort: high`。
- 保留 `modelSelection: true` 和 `modelDiscovery: true`，Lead 仍显式指定 Worker 的模型和推理强度。
- 实测新 Lead 会话创建 Worker 时，未传模型字段的 Worker 请求配置为 `reasoningEffort: high`。Lead 的说明中已移除“必须把 Worker 推理强度设为 max”的指示。
- 当前没有服务端硬拒绝低于 high 的显式参数；这是默认值而非强制锁定。

## 已知限制

1. **Codex 原生工具不受 guard 控制**
   Codex 自带 shell、文件工具、原生子代理等不属于 DSH 工具注册表，guard 无法隐藏。工作流依赖 AGENTS 规则和 Codex 自身权限模式。

2. **Guard 是显式拒绝名单**
   新添加的 Host 插件工具不会自动隐藏。测试时 reading-list 插件新增了 `reading_deliver`、`reading_report`、`reading_retry_daily_mail`，它们尚未包含在 guard v1.0.0 的名单中；如果使用 reading-list，需要把它们加入 `HOST_TOOL_DENY` 并重新加载。

3. **Agent Teams 不是审查/验收系统**
   它适合调度；没有 review 状态、结果正文和验收字段。Lead 需要主动使用 `workflow_record`。

4. **Worker 推理强度是默认值，不是硬锁**
   默认 high；Lead 保留显式 `reasoning_effort` 字段。若需要“低强度请求直接失败”，需要增加工具守卫或更改工具配置。

5. **Provider/模型依赖**
   模式固定使用 `opencode-go / deepseek-v4.1-flash`。Provider ID 或模型名称不同，必须修改 preset 的 `agentOptions` 和子智能体模型选择设置。`opencode-go` 的账号/API 授权是实现前提。

6. **Codex 原生 shell 无法写 `.git`**
   在默认 Auto review 沙箱下，Lead 无法直接 merge；当前通过 Lead 授权的 Worker 执行本地集成。该规则已写入 AGENTS.md。

7. **DSH/ACP 版本绑定**
   测试基于 DSH `0.3.0-rc.2`、ACP 适配器和 Codex ACP 的特定版本。升级 DSH/适配器/Codex 后需要重新跑烟雾测试和工具可见性检查。

8. **未验证项**
   DSH Host 重启后的会话/Worker 恢复；多 Worker 的真实合并冲突解决；大型长期项目；跨平台（Windows/macOS）工作树和命令差异；程序化 Token 预算控制；高并发或压测。

9. **ACP 模式预选问题**
   在标准模式下先预选 Codex ACP 的 Agent mode，再切换到自定义 DSH 模式，可能产生失效预选并报 `ACP_CONFIG_UNSUPPORTED`。先选择 DSH 模式，再选择 Codex ACP 模型可避免。

10. **自动完成通知与上下文**
    Worker 的最后一轮回答由 DSH 交付为完成通知；报告和 ledger 的设计仍需 Lead 检查实际产物，不能把报告本身当作验收证据。

## 结论

这套工作流在测试中实现了以下闭环：Codex Lead 委派 → DeepSeek Worker 执行 → 主动咨询 → 返工 → 独立审查 → 持久记录 → 并行集成 → 联合验收。它适合作为受控项目的多智能体工作流起点；在大型生产项目或升级 DSH 后，应重新验证工具边界、版本兼容性和恢复行为。
