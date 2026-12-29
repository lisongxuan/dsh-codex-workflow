# 导入指南

本文说明如何把本仓库的 Lead + DeepSeek Worker 工作流导入到另一台 DSH 环境。Lead 默认使用 Codex（已实测），也可以改用 Qoder CLI（配置级支持，未做真实握手实测）。导入分为三部分：

1. 准备 DSH、ACP 适配器、Lead CLI 登录（Codex 或 Qoder CLI）、DeepSeek Provider 和 DSH 原生功能。
2. 安装本仓库的两个本地 bundle（模式与守卫）。`1.2.0` 起三个模式 persona 已内置由单一来源生成的工作流规则。
3. 在目标项目中放置只含项目约定的 `AGENTS.md`（旧 preset 用兼容模板），启动新的 Lead 会话并做烟雾测试。

> 本仓库不包含任何 API Key、Codex 登录文件、DSH token 或用户级路径。下面的占位符 `<...>` 需要替换成你的路径和值。

## 0. 导入前检查

| 项目 | 要求 |
| --- | --- |
| DeepSeek Harness | 测试版本 `0.3.0-rc.2`，Web profile |
| Node.js | 测试环境为 `24.22.3`；DSH Web 与插件安装需要兼容版本 |
| DSH 模型 Provider | 存在名为 `opencode-go` 的路由，并且 `deepseek-v4.1-flash` 可以真正完成一次请求 |
| Codex（默认 Lead） | Codex ACP 适配器与 Codex CLI 可用，ChatGPT 登录成功 |
| Qoder CLI（可选） | 安装 Qoder CLI、完成 `qoder login`，并在 ACP 适配器添加 `qoder` Agent；可作 Lead 或 Worker（见 1.3） |
| Agent Teams | DSH 内置能力，可在会话模型菜单开启 |
| 工作树 | 安装/启用 DSH 官方实验插件“变更请求与工作树” |
| 凭据 | `OPENCODE_GO_API_KEY` / Codex 登录等只在目标机器上配置，**不要提交到本仓库** |

先用一个普通 DSH 会话验证 `opencode-go / deepseek-v4.1-flash` 能正常回复，再继续安装工作流。如果连普通请求都不可用，先检查 Provider 配置，不要从工作流模式开始排错。

## 1. 准备 DSH 组件

### 1.1 ACP 适配器

在 DSH 的 **插件** 页面安装 ACP 适配器。测试使用的版本是：

```text
@zaimokuza/dsh-acp-adapter@0.3.0-rc.2.2
```

DSH `0.3.0-rc.2` 的公开匹配版本在适配器 README 中标为 `0.3.0-rc.2.1`；`0.3.0-rc.2.2` 是测试时使用的候选包。请选择与你的 DSH 和适配器发行说明匹配的版本。

参考安装命令（来自适配器文档；如果你的 DSH 未安装为全局 CLI，则使用 Web 插件管理器）：

```sh
npx @deepseek-ai/dsh@0.3.0-rc.2 plugin --profile web add \
  @zaimokuza/dsh-acp-adapter@0.3.0-rc.2.1 --save-exact
```

安装后保持启用。升级 DSH 前请备份 profile 和会话数据，并阅读适配器的兼容性表。

### 1.2 Codex ACP Agent CLI 与登录（默认路径）

测试环境使用：

```text
@agentclientprotocol/codex-acp@2.16.0
Codex CLI 0.177.4
```

可以用 DSH 插件的 Agent 目录安装，也可以手动安装：

```sh
mkdir -p "$HOME/.local/codex-acp"
npm install --prefix "$HOME/.local/codex-acp" \
  @agentclientprotocol/codex-acp@2.16.0
```

启动登录：

```sh
"$HOME/.local/codex-acp/node_modules/.bin/codex" login
```

在无浏览器的 NAS/服务器上，优先查看 Codex CLI 的 device-auth 帮助：

```sh
"$HOME/.local/codex-acp/node_modules/.bin/codex" login --device-auth
```

确认登录状态：

```sh
"$HOME/.local/codex-acp/node_modules/.bin/codex" login status
```

测试环境显示 `Logged in using ChatGPT`。本仓库不依赖 API Key 登录 Codex。

然后在 DSH 的 **插件 → ACP 适配器** 中添加 Agent：

- 名称：`Codex`
- 启动命令：`<absolute-path>/node_modules/.bin/codex-acp`
- Runtime：`codex`
- Catalog id：`codex-acp`
- `args`：`[]`
- `env`：可留空
- 登录提示：`codex login`

测试环境对应的配置片段见 [`config-snippets/acp-codex-agent.example.yml`](../config-snippets/acp-codex-agent.example.yml)。如果使用 UI 添加，不要在已有 `agents` 表中覆盖其他 Agent 条目。保存后点击“重新检查/Recheck”，确认适配器能连接。

### 1.3 Qoder CLI（可选）

Qoder CLI 可以作主代理（Lead）或子代理（Worker）。安装、登录与 ACP 接入的最小步骤：

```sh
curl -fsSL https://qoder.com/install | bash
# 或者：npm install -g @qoder-ai/qodercli
qoder --version
qoder login
qoder --list-models
```

在 ACP 适配器添加 `qoder` profile：`command` 为 `qoder` 的绝对路径，`args` 为 `["--acp"]`，`catalogId` 为 `qoder`，登录提示 `qoder login`；对应 DSH provider 为 `acp-qoder`。参考片段见 [`config-snippets/acp-qoder-agent.example.yml`](../config-snippets/acp-qoder-agent.example.yml)，保存后重新检查适配器。登录环境变量（`QODER_PERSONAL_ACCESS_TOKEN` / `QODER_SERVICE_ACCOUNT_KEY`，二者互斥）不要写入本仓库。

模型 key、`ACP 主控模式` 的用法、后台/无人值守 Worker 的权限、换模型需新会话，以及未实测范围，统一见 [`qoder-guide.md`](qoder-guide.md)。首次配置请先确认模型菜单出现 `acp-qoder` 下的真实模型。

### 1.4 DeepSeek Provider（`opencode-go`）

本工作流的 Lead 模式在 `agentOptions` 中固定使用：

```yaml
provider: opencode-go
model: deepseek-v4.1-flash
reasoningEffort: high
```

因此目标环境必须有可用的 `opencode-go` Provider，且 `deepseek-v4.1-flash` 可以被调用。

测试 profile 的 Provider 片段是：

```yaml
- id: llm-pi-ai
  name: '@deepseek-ai/dsh-llm-pi-ai'
  config:
    providers:
      opencode-go:
        apiKeyEnv: OPENCODE_GO_API_KEY
```

完整片段见 [`config-snippets/opencode-go-provider.example.yml`](../config-snippets/opencode-go-provider.example.yml)。根据你的 DSH 安装方式：

- 如果使用环境变量：在启动 DSH 的环境中设置 `OPENCODE_GO_API_KEY`（不要写进仓库），重启 DSH；
- 如果使用 DSH 支持的 Provider 登录/设置界面：通过界面配置 `opencode-go` 的授权。

Provider 名称和模型 ID 是工作流配置的一部分。如果你使用不同的 Provider ID，不能直接导入后就期望模式可用；请修改 [`bundles/dsh-codex-workflow-preset/cordis.patch.yml`](../bundles/dsh-codex-workflow-preset/cordis.patch.yml) 中 `agentOptions` 的 `provider`/`model`，并同步修改下面的子智能体模型设置。

### 1.5 工作树插件与 Agent Teams

**工作树**：本工作流依赖 DSH 的工作树工具（`enter_worktree`、`exit_worktree`）。在插件页面安装或启用官方实验插件 **“变更请求与工作树”**（测试 profile 中的 bundle 包名为 `@deepseek-ai/dsh-experimental-forge-bundle`）。没有工作树工具时，Worker 无法按工作流规则（preset persona）使用独立工作树。

**Agent Teams**：这是 DSH 的内置能力，在会话的模型菜单中按会话开启。任务板初始状态、依赖和所有权由 `team_task_*` 工具管理。工具只在开启 Team 模式的会话中出现。

### 1.6 子智能体模型选择设置（可选，建议）

两个 Lead 模式（`Codex 主控模式`、`ACP 主控模式`）的 `subagent` 工具暴露 `provider`、`model`、`reasoning_effort` 字段。只有 Host 的“子智能体模型选择设置”允许对应路由时，Lead 才能用这些字段显式选择。测试 profile 的默认参考配置为：

```yaml
- id: subagent-model-selection-settings
  name: '@deepseek-ai/dsh-tool-subagent/model-selection-settings'
  config:
    enabled: true
    allowedModels:
      - provider: opencode-go
        model: deepseek-v4.1-flash
    defaultModel:
      provider: opencode-go
      model: deepseek-v4.1-flash
```

完整片段见 [`config-snippets/subagent-model-settings.example.yml`](../config-snippets/subagent-model-settings.example.yml)。该设置只保存 `provider/model`，不保存推理强度；Worker 的默认 `reasoningEffort: high` 来自工作流模式的 `agentOptions`。如果 Lead 不传模型字段，Worker 使用模式默认值。

如果还要让 Worker 使用 Qoder CLI，先用 `qoder --list-models` 或 DSH 模型选择器取得真实模型 key，再运行生成器并把输出合并进 `allowedModels`：

```sh
node scripts/render-qoder-subagent-settings.mjs --model <真实Qoder模型id>
```

生成器只打印 YAML（不写文件），保留默认 DeepSeek 路由并加入 `acp-qoder / <模型key>`；`--model` 必填并拒绝占位符。随后在 Lead 会话用 `list_subagent_models` 核对，再用 `subagent` 显式传 `provider: acp-qoder` 和真实 `model`；`reasoning_effort` 与后台权限等注意事项见 [`qoder-guide.md`](qoder-guide.md)。

## 2. 安装本仓库的两个 bundle

先把仓库克隆到 DSH 所在机器上的一个**长期保留**的目录，例如：

```sh
git clone <your-repo-url> ~/dsh-codex-workflow
```

本地 bundle 安装后是本地链接；不要安装后删除或移动仓库目录。升级时 `git pull` 后重新加载/重装 bundle。

本仓库当前的 bundle 版本是 `dsh-codex-workflow-preset` `1.2.0` 和 `dsh-codex-workflow-guard` `1.1.0`。安装前可以在仓库根目录运行下面的检查，确认提交的 persona 与规则源一致且不含 `{{`：

```sh
node scripts/render-workflow-personas.mjs --check
```

### 2.1 通过 DSH Web 插件页安装

在 DSH Web 的 **插件 → 添加插件** 中，依次安装并启用：

1. `<repo>/bundles/dsh-codex-workflow-guard`
2. `<repo>/bundles/dsh-codex-workflow-preset`

安装完成后：

- 插件页应能识别 guard 插件（测试中显示为“Codex 工作流守卫”）；
- 模式选择器应出现 `Codex 主控模式`、`ACP 主控模式` 和 `DSH 执行模式`；
- 如果这里只出现 bundle 包名，检查两个 bundle 是否都启用。

建议先安装 guard，再安装 preset；二者功能独立，但完整工作流两个都需要。`@local/...` 是本地包名，不需要 npm publish。

### 2.2 安装后重载

插件文件发生变化时，在 DSH 插件管理器中重新启用/重装对应 bundle，或重启 DSH Host。**已有会话保留它启动时的 Agent Preset revision**；新模式、修改后的 persona 或默认值只会在新的 Lead 会话中生效。若本地插件目录是仓库外的独立副本而不是指向仓库 `bundles/` 的链接，请先把新版本同步到那个副本（或改从仓库 `bundles/` 重新安装），否则只 `git pull` 不会更新运行中的插件。

## 3. 在目标项目中放置项目约定（AGENTS.md）

从 preset `1.2.0` 起，**通用 / Lead / Worker 工作流规则随模式 persona 提供**，单一来源是 [`templates/workflow-rules`](../templates/workflow-rules)（`common.md`、`lead.md`、`worker.md`），由 `scripts/render-workflow-personas.mjs` 生成到三个 preset persona。项目根目录的 `AGENTS.md` 只放项目自己的约定。

1. 把 [`templates/AGENTS.md`](../templates/AGENTS.md) 复制到目标项目根目录的 `AGENTS.md`，填写项目自己的构建/测试/代码风格/布局/文件所有权等约定，然后提交。
2. 项目 `AGENTS.md` 只写项目约定，**不要**再抄入 Lead/Worker 职责、Escalation、Worktree/Git、完成报告等工作流契约。它不能定义或授予工作流角色，也不能覆盖系统、开发者、用户指令或系统安全要求；有冲突时遵循更高优先级指令并向 Lead 报告。
3. 如果目标项目已有旧的 `AGENTS.md`（其中包含旧版工作流规则），先升级 preset 到 `1.2.0` 并加载新会话，再把项目原有约定迁入 [`templates/AGENTS.md`](../templates/AGENTS.md) 的结构并移除工作流职责段落。

### 仍在使用 preset 1.1.0 及更早版本

旧版 persona 只写了简短角色，期望项目 `AGENTS.md` 提供完整工作流契约。**在 preset 尚未升级前**，请把自动生成的 [`templates/AGENTS.compat.md`](../templates/AGENTS.compat.md) 作为项目 `AGENTS.md`（或与前一步的项目约定合并），不要让项目失去角色规则。该兼容模板与 `1.2.0` persona 来自同一规则源，由生成器同步维护；升级 preset 后应迁移回只含项目约定的 `AGENTS.md`，并建议删除不再需要的兼容契约。

### 规则源、生成与防漂移

工作流规则只修改 [`templates/workflow-rules`](../templates/workflow-rules) 下的三个文件：

- `common.md`：角色判定、通用约束、咨询/升级、Token 软目标、Agent Teams、守卫/台账、工作树/Git、任务分配契约；
- `lead.md`：Lead 职责（委派、并行规模、审查、返工、集成例外、沟通）；
- `worker.md`：Worker 职责与结构化完成报告。

修改后运行：

```sh
node scripts/render-workflow-personas.mjs          # 重新生成 preset persona 与 AGENTS.compat.md
node scripts/render-workflow-personas.mjs --check  # 检查漂移与 {{ 插值
```

不要手改 `bundles/dsh-codex-workflow-preset/cordis.patch.yml` 中的 persona 正文：`--check` 会把它与规则源比对。DSH 的 persona prefix 是提示词模板，完整的 `{{...}}` 组会严格解析为已注册提示词变量；规则正文、角色说明或已提交 persona 中出现 `{{` 会被检查拒绝，以免遇到未知/格式错误变量导致提示词组装失败。检查失败时先修正规则源再重新生成。

## 4. 启动 Lead 会话

1. 在目标项目工作区新建会话。
2. 在模式选择器中选择主控模式：Codex 主代理选 **Codex 主控模式**；Qoder CLI 主代理选 **ACP 主控模式**。
3. 在会话访问模式中选择适合的 DSH 权限。测试环境使用“完全权限/ danger-full-access”和 `approval: never`，以允许 Worker 写文件、执行测试和提交；生产项目可按自己的风险模型收紧，但需注意 Worker 的工具会被 DSH 权限门控。
4. 在模型菜单中选择 ACP 模型：Codex 选 **Codex ACP / Codex** 及可用模型（测试使用 `6 Luna`、推理等级 Low 作为机制验证）；Qoder 选 `acp-qoder` 下 Qoder 公布的模型 id（例如 `auto`、`ultimate`，以实际列出为准）。生产可自行选择模型和 Lead 推理等级。
5. 如果需要共享任务板，在模型菜单中开启 Agent Teams。

> 已知交互限制：不要先在标准模式下预选 ACP 的 Agent access mode，再切换到自定义 DSH 模式，否则可能得到 `ACP_CONFIG_UNSUPPORTED` 或失效的预选（在 Codex ACP 测试中复现）。先选模式，再选 ACP 模型；ACP 的 Agent 模式可在连接建立后调整。测试成功路径使用默认 `Auto review`。

> Qoder 边界：Qoder ACP 公布的 Agent 模式（Default / Accept Edits / Auto / Don't Ask / Bypass Permissions）没有只读/Plan 模式。`ACP 主控模式` 只收窄 DSH 工具；Qoder 自带的文件、shell 和子代理工具仍按 Qoder 自己的权限规则运行。需要 Lead 严格只读时，使用 Qoder 的 `--tools` 白名单或 `.qoder/agents/*.md` 的 `tools`/`disallowedTools` 并核实 DSH MCP 工具仍可见。

Lead 的具体模型/推理强度是**会话模型设置**，不是本仓库的固定配置；Worker 的默认模型/强度来自 Lead 模式（`Codex 主控模式` / `ACP 主控模式`）的 `subagent.agentOptions`。

## 5. 验证安装

建议用 [`examples/parallel-test`](../examples/parallel-test) 做一次最小闭环：

1. 新建一个测试项目（或临时仓库），把 `examples/parallel-test/fixture/` 下的文件复制到项目的 `workflow-tests/parallel/`。
2. 把只含项目约定的 `templates/AGENTS.md` 放到测试项目根目录并提交（旧 preset 改用 `templates/AGENTS.compat.md`；规则自身来自已加载的 preset persona）。
3. 新建 Lead 会话，按上一节配置主控模式（默认验证路径用 Codex 主控模式）。
4. 使用 [`examples/parallel-test/prompt.md`](../examples/parallel-test/prompt.md) 的示例指令，让三名 Worker 实现三个模块，Lead 独立审查、记录决定、合并并运行 `acceptance_check.py`。
5. 结果应出现 `ACCEPTANCE_OK`。参考实现和测试位于 `examples/parallel-test/reference/`，仅用于对照，不会自动出现在夹具里。

实际检查项：

- 插件页中 guard 和 preset 都已启用；
- 新会话模式选择器出现 `Codex 主控模式` / `ACP 主控模式` / `DSH 执行模式`；
- 仓库内 `node scripts/render-workflow-personas.mjs --check` 通过；
- 新 Lead/Worker 会话不需要项目 `AGENTS.md` 提供 Lead/Worker 规则也能按工作流规则工作（项目 `AGENTS.md` 只含项目约定）；
- Lead 可以通过 DSH `subagent` 创建 Worker，Worker 的模型/推理标签为 `DeepSeek V4.1 Flash` / `High`；
- Worker 可以调用文件、终端、搜索、任务板和消息工具（测试中 Worker 工具有 21 项）；
- Lead 的 `workflow_record` 可以写入 `.agents/workflow/ledger.jsonl`；
- Lead/Worker 的 DSH 工具列表中不出现 `ssh_*`、`reading_*`、`create_agent_session`（以及 Worker 不出现 `workflow_record` / `subagent`）。

以上运行时清单来自 `1.1.0` 及更早版本的 Codex Lead + DeepSeek Worker 实测。`1.2.0` 的规则拆分、生成与 `{{` 检查只做了本地生成/单元验证，**尚未**在运行中的 DSH 上重新加载新版 preset 并新开会话实测 persona 渲染；首次升级时请按清单逐项确认。Qoder Lead/Worker 仅完成配置级检查和文档/静态验证，尚未在真实安装环境验证 ACP 握手、模型菜单、工具可见性和只读边界。

## 6. 升级、卸载与回退

### 升级

```sh
cd ~/dsh-codex-workflow
git pull --ff-only
node scripts/render-workflow-personas.mjs --check
```

然后在 DSH 插件页重新加载/重装两个本地 bundle，或重启 DSH Host。修改模式后，**只有新 Lead 会话**使用新模式 revision；旧会话继续使用其启动时的 revision。升级后先跑一次烟雾测试。

注意：本地插件若是指向仓库 `bundles/` 的链接，`git pull` 后内容会更新；若插件目录是仓库外的独立副本（profile 的 `package.json` 直接 link 到那个副本目录），需要把仓库 `bundles/dsh-codex-workflow-preset` 和 `bundles/dsh-codex-workflow-guard` 的更新内容同步到已安装目录，或改从仓库 `bundles/` 重新安装，否则运行中的仍是旧副本。

从 `1.1.0` 升到 `1.2.0` 后，模式 persona 已包含完整工作流规则；按第 3 节把项目 `AGENTS.md` 迁移为只含项目约定即可，无需再保留旧版工作流契约。

### 卸载

在插件页禁用或移除两个本地 bundle。已有会话仍可能保留旧 revision；新的 Lead 会话不会再出现这些模式。确认不需要后，可以从目标项目回退项目 `AGENTS.md`（工作流规则在 preset 中，不依赖项目文件承载）。

### 回退

先用 `git log`/`git checkout <tag-or-commit>` 选择要部署的仓库版本，再通过插件页重新加载/重装。因为插件以本地目录链接安装，切换仓库版本后再加载即可；不建议手动修改 DSH profile 文件。

## 7. 常见问题

| 现象 | 检查与处理 |
| --- | --- |
| 模式菜单没有 `Codex 主控模式` | 确认 `dsh-codex-workflow-preset` 已安装并启用；重启/重新加载插件；新开会话 |
| 模型菜单没有 Codex | 检查 ACP 适配器、`codex-acp` 命令路径、Codex 登录和适配器“重新检查”结果 |
| 模式菜单没有 `ACP 主控模式` | 确认 preset 已是 1.1.0+（当前 1.2.0）并重新加载；旧会话保留启动时的模式 revision，需新开会话 |
| 新会话没有按完整工作流规则工作，或仍提示去 `AGENTS.md` 找角色规则 | 确认已加载 `1.2.0` preset 并新建 Lead 会话；项目 `AGENTS.md` 只写项目约定。若仍在使用 ≤1.1.0 的 preset，用 `templates/AGENTS.compat.md` 作兼容模板，或者先升级 preset 并重载 |
| persona 出现 `{{` 或提示词组装报变量/插值错误 | DSH persona prefix 会严格解析 `{{...}}`；运行 `node scripts/render-workflow-personas.mjs --check`，修正 `templates/workflow-rules` 源文本中的 `{{` 后重新生成。不要手改 `cordis.patch.yml` 的 persona 正文 |
| 模型菜单没有 Qoder / `acp-qoder` | 检查 Qoder CLI 安装、`qoder login`（或环境变量）、适配器 `qoder` profile 的 `command`/`args: ["--acp"]` 和“重新检查”结果；用 `qoder --list-models` 确认账号有可用模型 |
| Qoder Worker 报模型不可用 | 确认 `allowedModels` 中是 Qoder 实际公布的模型 id（由 `scripts/render-qoder-subagent-settings.mjs --model <id>` 生成），不是 `dsh-acp:current-config`；先用 `list_subagent_models` 核对 |
| `opencode-go / deepseek-v4.1-flash` 请求失败 | 先验证 Provider 授权与模型可用；检查 API 环境变量/登录；如 Provider ID 不同，修改 preset 的 `agentOptions` 和模型选择设置 |
| Lead 提示某个宿主工具不可用 | 检查 `codex-workflow-guard`；它按 `HOST_TOOL_DENY` 隐藏 ssh/reading/create_agent_session。若任务确实需要这些工具，可在源文件中调整名单并重新加载，或改用普通模式 |
| Worker 的工具不足以完成任务 | 查看 Worker 会话的工具列表；Worker 应有文件、bash、搜索、任务/消息工具。需要宿主工具时，按角色调整 guard 的拒绝名单 |
| Worker 默认不是 High | 确认新 Lead 会话使用了 v1.0.4+（当前 1.2.0）模式包。测试环境中 Worker 请求配置为 `reasoningEffort: high`；如果 Lead 显式传了其他字段，可能覆盖默认值 |
| `workflow_record` 不存在 | 确认 guard 插件已启用且当前模式/会话是新 revision；Worker 和非工作流模式本来不应看到该工具 |
| Lead 无法直接 `git merge` | Codex 原生 shell 可能无法写 `.git`；按工作流规则（preset persona）的集成例外，让 Lead 明确授权可信 DSH Worker 执行本地合并，再由 Lead 复核 |
| Agent Teams 中不能自定义任务 ID | 任务 ID 由 `team_task_create` 生成（`task-1` 等）；BOARD-xx 只能写在 subject。使用返回的真实 ID |
| Agent Teams 没有 `REVIEW`/`ACCEPTED` | 原生任务状态只有 `pending`/`in_progress`/`completed`；Lead 的审查/接受结论写入 `workflow_record` 台账 |
| 切换模式后报 `ACP_CONFIG_UNSUPPORTED` | 多半是先前在标准模式中预选了 Codex ACP 的 Agent access mode。新建会话，先选 DSH 模式再选 ACP 模型；不要在切换前预选 ACP 模式 |
| `reading_*` 仍出现在 Lead 工具中 | guard v1.1.0 的显式名单可能落后于 reading-list 插件新增的工具（如 `reading_deliver`、`reading_report`、`reading_retry_daily_mail`）。把它们加入 `HOST_TOOL_DENY` 并重新加载；见 `docs/verification.md` |
| 合并/提交被 Codex 沙箱阻止 | 这是 Codex 原生 shell 的文件系统限制；不要绕过沙箱，使用 Lead 授权的 Worker 集成流程，或在 Codex/DSH 设置中明确选择符合安全策略的模式 |
| 合并/提交被 Qoder 权限阻止 | 不要绕过 Qoder 权限；按同样方式授权可信 DSH Worker 执行本地合并，或在 Qoder 自己的权限规则中调整 |

## 8. 配置参考

- ACP Agent 配置：[`config-snippets/acp-codex-agent.example.yml`](../config-snippets/acp-codex-agent.example.yml)
- Qoder ACP Agent 配置：[`config-snippets/acp-qoder-agent.example.yml`](../config-snippets/acp-qoder-agent.example.yml)
- DeepSeek/OpenCode Go Provider：[`config-snippets/opencode-go-provider.example.yml`](../config-snippets/opencode-go-provider.example.yml)
- 子智能体模型选择设置：[`config-snippets/subagent-model-settings.example.yml`](../config-snippets/subagent-model-settings.example.yml)
- 工作流规则单一来源：[`templates/workflow-rules`](../templates/workflow-rules)
- 项目约定模板：[`templates/AGENTS.md`](../templates/AGENTS.md)
- 旧版 preset 兼容模板：[`templates/AGENTS.compat.md`](../templates/AGENTS.compat.md)
- 工作流规则/persona 生成器：[`scripts/render-workflow-personas.mjs`](../scripts/render-workflow-personas.mjs)
- Qoder 子智能体路由生成器：[`scripts/render-qoder-subagent-settings.mjs`](../scripts/render-qoder-subagent-settings.mjs)
- Qoder 接入指南：[`qoder-guide.md`](qoder-guide.md)
- 守卫插件说明：[`bundles/dsh-codex-workflow-guard/docs/DETAIL.md`](../bundles/dsh-codex-workflow-guard/docs/DETAIL.md)
- 日常操作：[`docs/operations.md`](operations.md)
- 设计说明：[`docs/architecture.md`](architecture.md)
- 验证与限制：[`docs/verification.md`](verification.md)
