# Qoder CLI 指南

Qoder CLI 可以作为主代理（Lead）或子代理（Worker）接入本工作流。默认的导入路径仍是 Codex Lead + DeepSeek Worker；Qoder 目前是**配置级支持**，验证范围见文末。

## 安装、登录与 ACP 接入

官方 ACP 文档：<https://docs.qoder.com/zh/cli/acp>。Qoder 的 ACP 入口是 `qoder --acp`（stdio），不是子命令。

```sh
curl -fsSL https://qoder.com/install | bash
# 或者：npm install -g @qoder-ai/qodercli
qoder --version
qoder login
qoder --list-models
```

登录也可以使用环境变量 `QODER_PERSONAL_ACCESS_TOKEN` 或 `QODER_SERVICE_ACCOUNT_KEY`（二者互斥）；服务账号会禁用 BYOK。凭据只放在本机，不要提交到仓库。ACP 模式复用登录态或环境变量，DSH 适配器不保存 token。

在 DSH 的 ACP 适配器中添加 Agent，参考 [`config-snippets/acp-qoder-agent.example.yml`](../config-snippets/acp-qoder-agent.example.yml)，并保留已有的 Codex 条目：

- profile id：`qoder`；DSH provider 路由为 `acp-qoder`
- `command`：DSH 主机上 `qoder` 的绝对路径
- `args`：`["--acp"]`（必须放在 `args`，不要写进 `command`）
- `env`：可留空；`loginHint`：`qoder login`
- 可选的 `--model <模型 key>` 用于固定默认模型；不改配置时在 DSH 菜单里选
- 没有 `runtime` 字段；这是 generic ACP profile

保存后重新检查适配器。适配器不会替 Agent 执行 ACP authenticate 流程。

## 模型选择

Qoder 会在 ACP 会话中公布当前账号启用的模型（`configOptions.model`）。可用 `qoder --list-models` 查看模型 key，CLI 也可用 `--model <key>` 和 `--reasoning-effort <low|medium|high|xhigh|max>`。模型 key 随账号、BYOK 和服务端目录变化，不要写死列表；README 和配置里不固定模型名。

- DSH 模型菜单里的 model id 就是 Qoder 公布的 key（例如 `auto`；实际以菜单或 `qoder --list-models` 为准）。
- `dsh-acp:current-config`（界面显示“Agent 当前配置”）只在 Qoder 没有公布任何模型时作为回退。Qoder 正常会公布模型，因此不要把它当作稳定路由；只有在实际探测到目录为空时才使用。
- 在 DSH 中更换 Qoder 模型需要新建会话（或新建子代理）。DSH 适配器目前只对 OpenCode/CodeBuddy 支持同配置内原地切模，Qoder 是 generic profile。
- Qoder 的 `--agent <name>` 等启动配置属于 profile；DSH 模型菜单不选择 Qoder agent 名称，需要用多个 Qoder agent 时添加多个 profile。

## 作为 Lead（主代理）

1. 按上面完成安装、登录和 `qoder` profile。
2. 新建会话，先在模式选择器选 **ACP 主控模式**。
3. 在模型菜单中选择 `acp-qoder` 下 Qoder 实际公布的模型；需要共享任务板时开启 Agent Teams。
4. 如需限制 Qoder 自带的原生工具，使用 Qoder 侧配置，例如 `args: ["--acp", "--tools", "Read,Grep,Glob"]`，或 `.qoder/agents/*.md` 中的 `tools`/`disallowedTools` 定义；`--tools` 只限制 Qoder 内置工具，DSH MCP 工具仍受 DSH 模式和 guard 控制。这些参数在 `--acp` 下的实际效果未实测。

`ACP 主控模式` 对 DSH 工具的限制与 `Codex 主控模式` 相同，包含 `workflow_record` 和 Agent Teams 工具。但 Qoder 自带的文件、shell 和内部子代理不经过 DSH 工具注册表，不受 guard 控制。Qoder ACP 公布的权限模式是 Default / Accept Edits / Auto / Don't Ask / Bypass Permissions，**没有只读/Plan 模式**；`--permission-mode plan` 是 Qoder CLI 的遗留选项，不等于 ACP 只读模式。因此 Lead 的“只读”是角色规则、Qoder 侧工具限制和 DSH 工具边界的组合，不是硬沙箱。

从 preset `1.2.0` 起，`ACP 主控模式` 的 persona 已内置由 `templates/workflow-rules` 生成的完整工作流规则；项目 `AGENTS.md` 只需写项目自己的约定。仍在使用 `1.1.0` 时，请把 `templates/AGENTS.compat.md` 作为兼容模板，升级后迁移。

## 作为 Worker（子代理）

Worker 默认仍使用 `opencode-go / deepseek-v4.1-flash`。要让 Worker 使用 Qoder CLI：

1. 先取得真实模型 key：`qoder --list-models` 或 DSH 模型选择器。
2. 生成子智能体模型选择片段并合并进 Host 的 `subagent-model-selection-settings.allowedModels`：

   ```sh
   node scripts/render-qoder-subagent-settings.mjs --model <真实Qoder模型key>
   ```

   脚本只把 YAML 打印到标准输出，不修改文件；会保留默认 DeepSeek 路由，并加入 `acp-qoder / <模型key>`。`--model` 必填，拒绝占位符；可用 `--provider` 覆盖（默认 `acp-qoder`）。
3. 在 Lead 会话中调用 `list_subagent_models` 确认已授权路由，再用 `subagent` 显式传 `provider: acp-qoder` 和 `model: <真实模型key>`。子代理仍使用 `dsh-worker` preset。

`allowedModels` 属于 Host 的“子智能体模型选择设置”，不是 `dsh-tool-subagent` 的字段；不要省略 `model`。显式传 provider/model 时，DSH 工具会清掉模式默认的 `reasoning_effort: high`（已由测试覆盖），由目标模型决定默认强度；除非 Qoder ACP 明确公布了对应档位，否则不要传 `reasoning_effort`。

`subagent_fork` 不可用于 ACP 子会话；Qoder 内部子代理也不属于 DSH 管理的 Worker，不要用它们替代 DSH 子代理。

### 无人值守 Worker 的权限

Qoder 在 ACP 下会把需要确认的操作通过 `session/request_permission` 发给客户端。DSH 适配器默认只允许主会话询问人工；后台 ACP 成员（包括用 Qoder 作 LLM 的路由派生的子代理）会拒绝或取消需要人工确认的步骤并报告原因，所以不能假设无人值守 Worker 能一直等到确认。

需要无人值守运行时，在 Qoder 侧配置权限，并确保工作目录是 Qoder 的 trusted directory（非默认权限模式在未信任目录会回退为 Default）：

- 启动参数示例：`--permission-mode auto`（或按风险模型选择 Bypass Permissions / Don't Ask 加明确允许规则）；也可在 DSH 团队审批设置中允许成员询问人工。
- Qoder 调用 MCP 工具默认可能逐次询问。DSH 桥接的 MCP server 名对 generic profile 是随机的 `dshteam_<nonce>`，不能写死；Qoder 侧可用 `mcp__*` 通配放开审批，但这只影响 Qoder 侧，DSH 的工具/preset/guard 仍然独立生效。

这些权限参数在 ACP 模式下的实际效果未实测；`--permission-mode` 等是 Qoder CLI 启动参数，需通过适配器 `args` 传入。

## 验证范围

以下是截至 2026-12-29 的静态核查与官方文档结论，**不是已实测环境**：

- 官方文档：<https://docs.qoder.com/zh/cli/acp>、installation、authentication、cli-reference、model、subagent、permissions、mcp-servers。
- 静态检查 npm 包 `@qoder-ai/qodercli@1.2.7`（调研时的 `latest`）；粗略检查过 `1.1.112`，完整核查以 `1.2.7` 为准。`1.1.112` 是 `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2` 内置 Agent 目录快照中的 Qoder 条目版本，只是安装元数据；两者是同一个包，**都没有安装或运行过**。
- 适配器版本是另一件事：本仓库测试环境使用 `@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2`。适配器可能把 Qoder 版本与目录快照比较并显示版本不同，但这不阻断使用，也不代表已验证通过。
- 本仓库实际运行的是配置/单元测试：`node scripts/render-workflow-personas.mjs --check`（通过）、`node --test tests/guard.test.mjs tests/dsh-route.test.mjs tests/persona-generation.test.mjs`（16 项通过）和 `python3 -m unittest discover -s tests -p 'test_*.py' -v`（20 项通过）。覆盖规则单一来源生成三个 persona、`--check` 漂移检测与 `{{` 插值拒绝、项目 `AGENTS.md` 仅项目约定、profile 到 `acp-qoder` 的映射、`allowedModels`/生成器（含 YAML 歧义模型 id 保持字符串）、双 Lead 守卫、`acp` 路由下显式模型清除默认推理强度等。这些是静态/单元检查，不是运行中 DSH 的会话或插件重载实测。
- **未做**：安装 Qoder、登录、付费任务、`qoder --acp` 握手、DSH 模型菜单、Qoder 工具可见性、Qoder Lead 调用 DSH `subagent`、Qoder Worker 端到端、后台权限、`--tools`/`--agent`/`--permission-mode` 在 ACP 下的效果、只读边界。

首次在真实环境使用时，请依次确认：`qoder --version` 和 `qoder --list-models` 正常；适配器“重新检查”能连接；新会话先选 `ACP 主控模式` 再选 `acp-qoder` 的真实模型；DSH 工具表包含 `workflow_record` 且隐藏宿主工具；Qoder Worker 能通过 `subagent` 执行；无人值守场景的权限确认符合预期。

## 排错

| 现象 | 检查与处理 |
| --- | --- |
| 模型菜单没有 Qoder / `acp-qoder` | 检查安装、`qoder login`（或环境变量）、profile 的 `command` 绝对路径和 `args: ["--acp"]`、适配器“重新检查”结果；用 `qoder --list-models` 确认账号有可用模型 |
| 模式菜单没有 `ACP 主控模式` | 确认 preset 是 1.1.0+（当前 1.2.0）并重新加载；旧会话保留启动时的 revision，需新开会话 |
| Qoder Worker 报模型不可用 | `allowedModels` 中必须是实际模型 key（由生成器按真实 key 生成）；先用 `list_subagent_models` 核对 |
| 后台 Worker 卡在确认或被拒绝 | 是 Qoder 权限询问与后台成员无法应答导致；按“无人值守 Worker 的权限”在 Qoder 侧配置，并确认可信目录 |
| 更换 Qoder 模型不生效 | 换模型需新建会话；不要在旧会话里依赖原地切模 |
