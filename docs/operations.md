# 使用说明

这篇说明面向日常使用。安装步骤见 [`import-guide.md`](import-guide.md)。

## 会话准备

1. 在目标项目的 DSH 工作区新建会话。
2. 先在输入框的模式选择器中选择主控模式：
   - Codex 主代理：**Codex 主控模式**；
   - Qoder CLI 等 ACP CLI 主代理：**ACP 主控模式**。
3. 设置 DSH 访问模式/权限。测试环境使用“完全权限”，以允许 Worker 自动写文件、运行命令。
4. 在模型菜单中选择已接入的 ACP 模型：Codex 会话选 Codex ACP 的模型；Qoder 会话选 `acp-qoder` 下 Qoder 公布的模型（可从 DSH 模型选择器或 `qoder --list-models` 查看真实 id）。Lead 的推理强度也是这里的会话模型设置的一部分。Qoder 的 DSH 适配器不支持在同一配置内原地切模，换模型需要新会话。
5. 如果需要共享任务板，在模型菜单开启 **Agent Teams**。

**不要**在标准模式下先选 ACP 的 Agent access mode，再切换成自定义 DSH 模式。这个顺序在 Codex ACP 测试中曾造成失效预选，首个请求报 `ACP_CONFIG_UNSUPPORTED`。先选 DSH 模式，再选 ACP 模型。Qoder ACP 原生工具与权限由 Qoder 自己管理，DSH 模式不会把它们变成只读；需要严格只读时，用 Qoder 自己的工具白名单/权限规则约束。

## Worker 的默认模型与推理强度

两个 Lead 模式（`Codex 主控模式` 和 `ACP 主控模式`）创建 Worker 时默认使用：

```text
provider: opencode-go
model: deepseek-v4.1-flash
reasoningEffort: high
```

Lead 的 `subagent` 工具仍暴露 `provider`、`model`、`reasoning_effort` 字段（由模式的 `modelSelection` 开启）。如果 Lead 不传这些字段，Worker 使用模式的默认值；如果 Lead 显式传入字段，则使用传入的模型/强度（同时需要 Host 的子智能体模型选择设置允许该路由）。

当前工作流规则（`templates/workflow-rules/lead.md`，生成到 Lead persona）不要求 Lead 为 Worker 指定某种推理强度。这意味着默认是 high，但 Lead 仍有显式覆盖能力。若要强制某一个强度，需要在模式/插件或工具守卫层另外实现。

如果要更换 Provider 或模型，编辑 [`../bundles/dsh-codex-workflow-preset/cordis.patch.yml`](../bundles/dsh-codex-workflow-preset/cordis.patch.yml) 的 Lead `tool-subagent.config.agentOptions`，重新安装 preset bundle，并新建 Lead 会话。

## 让 Worker 使用 Qoder CLI（可选）

Worker 默认仍在 DeepSeek 路由（`opencode-go / deepseek-v4.1-flash`）上。若要让某个 Worker 使用 Qoder CLI，按 [`qoder-guide.md`](qoder-guide.md) 的“作为 Worker”一节操作：用真实模型 key 生成并合并 `allowedModels`，再由 Lead 通过 `subagent` 显式指定 `provider: acp-qoder` 和模型。模型选择、`reasoning_effort` 与后台权限注意事项也集中在该指南。

## 推荐的任务流程

### 1. 初始派发

Lead 应说明：

- 任务 ID 与目标；
- 工作树名和基准分支；
- 文件所有权与禁止修改的文件；
- 验收标准、依赖和验证命令；
- 是否需要本地提交；
- 完成时的汇报格式。

### 2. Worker 执行

Worker 使用自己的独立工作树，运行相关测试并在本地提交（如任务要求）。Worker 不创建子 Agent；它在自身工作树和权限范围内自主处理常规实现与调试。

### 3. 主动咨询

当 Worker 遇到需求歧义、需要改变设计、遇到跨范围依赖、冲突或连续两次尝试失败时，通过 `send_message` 发送：

```json
{
  "task_id": "T01",
  "status": "NEEDS_ADVICE",
  "problem": "需要决策的具体问题",
  "evidence": ["可复现的事实或测试结果"],
  "attempts": ["已尝试的方案"],
  "options": [
    {"id": "A", "description": "方案 A"},
    {"id": "B", "description": "方案 B"}
  ],
  "recommendation": "A",
  "decision_required": "需要 Lead 做出的具体决定"
}
```

Worker 会等待 Lead 的回复并继续原会话。Lead 的回复应包含明确的 `task_id`、决定和继续工作的指示。

### 4. Lead 审查

Lead 不应只接受完成报告。它应：

1. 用 DSH 文件工具检查实际代码、测试和 diff；
2. 在正确的工作树/提交上独立运行至少一次关键验证（可用自己的原生 shell，或通过允许的验证路径）；
3. 检查测试是否真正覆盖验收条件；
4. 记录审查结论：

```json
{
  "task_id": "task-1",
  "verdict": "ACCEPTED",
  "summary": "实际检查内容、测试命令与结果",
  "evidence": ["文件路径", "commit", "测试输出"]
}
```

`workflow_record` 会追加到项目的 `.agents/workflow/ledger.jsonl`。它是 Lead 工具；Worker 看不到它。

### 5. 返工

发现缺陷时：

- Lead 用 `workflow_record` 记录 `REWORK_REQUIRED` 及具体原因；
- 使用 `send_message` 把最小必要的问题、复现证据和新增验收标准发回**同一个 Worker**；
- Worker 修复并增加回归测试后重新报告；
- Lead 再次独立检查并记录结论。

只有在原 Worker 会话确实不可用时才改用新 Worker，并记录原因。

### 6. 集成与最终验收

Lead 确认每个分支确实对应被审查的 commit 后，执行本地集成并运行联合测试。注意：

- Lead CLI 的原生 shell（已实测为 Codex 默认沙箱）可能无法写共享 `.git`，无法直接 merge；
- 不要绕过沙箱。按工作流规则（preset persona）中的集成例外，Lead 可以明确授权一个可信 DSH Worker 执行本地合并和运行组合测试，然后 Lead 自己检查集成后的文件和结果；
- 不 push、不删除工作树，除非有明确授权；
- 最终验收必须基于整合后的实际结果，而不能只看各 Worker 的局部测试报告。

## Agent Teams 使用建议

- 当任务超过一个、存在依赖，或者需要让多个 Worker 同时推进时，再开启任务板；很小的单一任务不必增加任务板开销。
- 任务 ID 由 `team_task_create` 返回（如 `task-1`）；不要把 `BOARD-01` 当成真实 ID。
- 如果 Lead 为 Worker 指派负责人，先 `team_task_get` 取最新 revision，再执行 `reassign`；Worker 自己领取就绪任务时使用 `claim`。
- 任务完成状态使用 `complete`；`reopen` 后负责人会被清空，且依赖任务不会自动级联。
- 任务板的 `description` 不是结果正文存储。重要审查结论和证据写到 `workflow_record` 台账中。

## 提示词与 Token 开销

`templates/workflow-rules/common.md`（生成到各 persona）中的上下文目标只是软建议，例如：

- Lead 任务分配：约 300–800 tokens；
- Worker 完成报告：约 200–500 tokens；
- 咨询：约 300–800 tokens；
- Lead 决策：约 100–400 tokens；
- 简短错误/测试摘要：约 100–300 tokens；
- 大的阶段性总结：约 1000–2000 tokens。

具体软件没有程序化 TPM/上下文预算控制。要降低费用：优先使用任务明确的 Worker，避免重复报告，避免盲目重复消息，长日志放在文件里并只发送路径与摘要。

## 失败排查

### Worker 看不到需要的工具

先查看 Worker 工具列表：

- 正常编码 Worker 应有文件读写/编辑、`bash`、搜索、`todo_write`、`send_message` 等；
- 它没有 `subagent` 和 `workflow_record`（这是设计如此）；
- 如果任务确实需要 SSH、阅读列表或创建独立 ACP 会话，当前 guard 会隐藏它们。考虑改用普通模式，或修改 guard 的 `HOST_TOOL_DENY` 并按需重新加载。

### Lead 不调用 `workflow_record`

- 确认 guard 插件已启用，且当前是新 revision 的 Lead 模式（`Codex 主控模式` 或 `ACP 主控模式`）会话；
- 检查 Lead 是否看到了 `workflow_record`；
- 确认新会话已加载带工作流规则的 preset revision（`1.2.0` 起 persona 自带规则）；项目 `AGENTS.md` 只提供项目约定，不承载 Lead/Worker 规则（仍在使用 ≤1.1.0 旧 preset 时需按导入指南使用兼容模板）。

### 模式或 Worker 行为不符合预期

- 看当前会话的 DSH 模式是否真的是 `Codex 主控模式` 或 `ACP 主控模式`；
- 修改过 bundle 后，旧会话不会自动获得新模式；新建 Lead 会话；
- 升级 DSH/插件后，先在普通会话验证 Provider，再用烟雾测试验证工作流。

### 让 Lead 改分支或直接写代码

当前规则是 Lead 负责审查与集成，不负责常规实现。如果确实必须由 Lead 做异常修正，应在报告中说明原因。Lead CLI 自带的 shell/文件工具能力由该 CLI 自己的权限控制（Qoder 的 ACP 模式没有只读/Plan 档位），DSH guard 无法限制。

## 相关文档

- 安装与跨环境导入：[`import-guide.md`](import-guide.md)
- 角色与工具体系：[`architecture.md`](architecture.md)
- 测试记录与已知限制：[`verification.md`](verification.md)
- guard 说明：[`../bundles/dsh-codex-workflow-guard/docs/DETAIL.md`](../bundles/dsh-codex-workflow-guard/docs/DETAIL.md)
