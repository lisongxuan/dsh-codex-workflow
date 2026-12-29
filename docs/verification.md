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

- `dsh-codex-workflow-preset` 1.0.4 起将 Lead 的 `tool-subagent.config.agentOptions` 固定为 `opencode-go / deepseek-v4.1-flash`、`reasoningEffort: high`；1.1.0 保留该默认值。
- 保留 `modelSelection: true` 和 `modelDiscovery: true`，Lead 仍显式指定 Worker 的模型和推理强度。
- 实测新 Lead 会话创建 Worker 时，未传模型字段的 Worker 请求配置为 `reasoningEffort: high`。Lead 的说明中已移除“必须把 Worker 推理强度设为 max”的指示。
- 当前没有服务端硬拒绝低于 high 的显式参数；这是默认值而非强制锁定。

### Qoder CLI 接入（配置级）

以下内容来自官方文档、对 npm 包 `@qoder-ai/qodercli@1.2.7` 的只读静态检查，以及本仓库的配置/单元检查。`1.1.112` 和 `1.2.7` 是同一个 npm 包的不同版本：`1.1.112` 只是 `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2` 内置目录快照中的条目，`1.2.7` 是调研时静态检查的 `latest`；两者都未安装或运行。**没有在安装 Qoder CLI 的环境运行真实 ACP 握手、模型目录、工具可见性或完整工作流**；不包含付费任务验证。细节与操作见 [`qoder-guide.md`](qoder-guide.md)。

本机实际运行的单元/配置检查：

- `node --test tests/guard.test.mjs tests/dsh-route.test.mjs`：9 项通过。覆盖 guard 两个 Lead 模式可写 ledger、Worker/其他 preset 被拒、切换 preset 更新限制；真实 DSH `dsh-tool-subagent` 行为（显式 `acp-qoder` + 真实 model 且不传 `reasoning_effort` 时清除工具默认 `high`，默认 DeepSeek Worker 仍保留 `high`）；ACP 适配器把 `qoder` profile 映射到 `acp-qoder`、保留公布的模型 id，`current-config` 仅作回退 id 识别。
- `python3 -m unittest discover -s tests -p 'test_*.py' -v`：13 项通过。覆盖 preset 与片段可被 PyYAML 解析、`acp-dsh-lead` 与 `codex-dsh-lead` 除 persona 外插件配置一致、生成器必填并拒绝占位符/输出可解析，以及生成器对 YAML 歧义模型 id（如 `true`/`null`/`on`/`123`）保持字符串输出。

- 官方 ACP 文档 <https://docs.qoder.com/zh/cli/acp> 确认入口为 `qoder --acp`（stdio）；登录为 `qoder login`，也支持 `QODER_PERSONAL_ACCESS_TOKEN` / `QODER_SERVICE_ACCOUNT_KEY`（二者互斥，凭据不入库）。
- ACP 适配器用 profile id `qoder` 注册 DSH provider 路由 `acp-qoder`；示例片段为 `config-snippets/acp-qoder-agent.example.yml`（`command` 为绝对路径，`args: ["--acp"]`）。
- 模式包 1.1.0 新增 `acp-dsh-lead`（显示名 **ACP 主控模式**），DSH 工具边界与 `codex-dsh-lead` 相同，供 Qoder CLI 等 ACP CLI 作主代理；`codex-dsh-lead`、`dsh-worker` 及 Worker 默认的 `opencode-go / deepseek-v4.1-flash` + `high` 不变。
- 守卫插件 1.1.0 把 Lead 角色集合扩展为 `codex-dsh-lead` 和 `acp-dsh-lead`：两个模式都可用 `workflow_record`、都隐藏 `ssh_*`、`reading_*`、`create_agent_session`；`dsh-worker` 仍隐藏这些宿主工具和 `workflow_record`，其他 preset 仍只隐藏 `workflow_record`。
- Qoder ACP 会公布账号启用的实际模型和模式/推理配置；模型 id 从 DSH 模型选择器或 `qoder --list-models` 取得。`dsh-acp:current-config` 只是 Agent 未公布模型时的回退，不作为稳定路由，文档和示例不写死它。
- Qoder 作子代理时仍使用 `dsh-worker` preset，由 Lead 通过 `subagent` 显式传 `provider: acp-qoder` 和真实 `model`；`allowedModels` 用 `scripts/render-qoder-subagent-settings.mjs --model <真实Qoder模型id>` 生成（脚本强制要求真实模型 id，保留默认 DeepSeek 路由）。真实 DSH `dsh-tool-subagent` 行为测试确认：显式传 provider/model 且不传 `reasoning_effort` 时会清除工具默认的 `high`，由目标模型决定默认强度；真实 Qoder 子代理链路未测。
- Qoder ACP 公布的 Agent 模式为 Default / Accept Edits / Auto / Don't Ask / Bypass Permissions，没有只读/Plan 模式。Lead 的只读是角色规则和 DSH 工具边界，不是 DSH guard 或 Qoder ACP 模式对 Qoder 原生文件/shell/子代理工具的强制限制；`--tools` 白名单或 `.qoder/agents/*.md` 可作约束手段，但在 ACP 模式下的实际效果未实测。
- Qoder 在 ACP 下把需要确认的操作作为 `session/request_permission` 发给客户端；DSH 适配器默认只允许主会话询问人工，后台 ACP 成员会拒绝或取消需要确认的步骤。无人值守 Worker 需在 Qoder 侧配置权限（如 `--permission-mode auto` 或 allow 规则）并确保目录是 Qoder trusted directory；该行为基于源码/文档检查，未实测。

## 已知限制

1. **Lead CLI 原生工具不受 guard 控制**
   Codex/Qoder CLI 自带 shell、文件工具、原生子代理等不属于 DSH 工具注册表，guard 无法隐藏。工作流依赖 AGENTS 规则和该 CLI 自身权限模式。Qoder ACP 没有只读/Plan 模式，不能靠 guard 或模式选择保证 Qoder 原生工具只读。

2. **Guard 是显式拒绝名单**
   新添加的 Host 插件工具不会自动隐藏。测试时 reading-list 插件新增了 `reading_deliver`、`reading_report`、`reading_retry_daily_mail`，它们尚未包含在 guard v1.1.0 的名单中；如果使用 reading-list，需要把它们加入 `HOST_TOOL_DENY` 并重新加载。

3. **Agent Teams 不是审查/验收系统**
   它适合调度；没有 review 状态、结果正文和验收字段。Lead 需要主动使用 `workflow_record`。

4. **Worker 推理强度是默认值，不是硬锁**
   默认 high；Lead 保留显式 `reasoning_effort` 字段。若需要“低强度请求直接失败”，需要增加工具守卫或更改工具配置。

5. **Provider/模型依赖**
   模式固定使用 `opencode-go / deepseek-v4.1-flash`。Provider ID 或模型名称不同，必须修改 preset 的 `agentOptions` 和子智能体模型选择设置。`opencode-go` 的账号/API 授权是实现前提。

6. **Lead 原生 shell 可能无法写 `.git`**
   实测 Codex 在默认 Auto review 沙箱下无法直接 merge，当前通过 Lead 授权的 Worker 执行本地集成，规则已写入 AGENTS.md。Qoder 的等效行为未实测，如遇权限阻止应同样授权 Worker 集成，不绕过权限。

7. **DSH/ACP 版本绑定**
   测试基于 DSH `0.3.0-rc.2`、ACP 适配器和 Codex ACP 的特定版本。升级 DSH/适配器/Codex/Qoder CLI 后需要重新跑烟雾测试和工具可见性检查。

8. **未验证项**
   DSH Host 重启后的会话/Worker 恢复；多 Worker 的真实合并冲突解决；大型长期项目；跨平台（Windows/macOS）工作树和命令差异；程序化 Token 预算控制；高并发或压测。

9. **ACP 模式预选问题**
   在标准模式下先预选 Codex ACP 的 Agent mode，再切换到自定义 DSH 模式，可能产生失效预选并报 `ACP_CONFIG_UNSUPPORTED`。先选择 DSH 模式，再选择 ACP 模型可避免。Qoder ACP 是否有同样问题未测。

10. **自动完成通知与上下文**
    Worker 的最后一轮回答由 DSH 交付为完成通知；报告和 ledger 的设计仍需 Lead 检查实际产物，不能把报告本身当作验收证据。

11. **Qoder CLI 未做真实环境验证**
    本机未安装 Qoder CLI，且不登录/不运行付费任务，因此未验证真实 ACP 握手、模型菜单、`qoder --acp` 工具可见性、Qoder 作 Lead 的 DSH 工具桥、Qoder 作 Worker 的 `subagent` 端到端流程、只读约束或集成合并。以上仅配置级支持；升级 DSH/ACP 适配器/Qoder CLI 后需重新验证。Qoder 模型 id 随账号/服务端变化，不要在配置或文档中固定。

## 结论

这套工作流在 Codex Lead + DeepSeek Worker 路径上实测了以下闭环：Lead 委派 → Worker 执行 → 主动咨询 → 返工 → 独立审查 → 持久记录 → 并行集成 → 联合验收。Qoder CLI 的 Lead/Worker 接入已落到模式、守卫、配置片段与生成器，但只做了配置级验证。它适合作为受控项目的多智能体工作流起点；在大型生产项目或升级 DSH 后，应重新验证工具边界、版本兼容性和恢复行为。
