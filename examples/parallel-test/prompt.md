```text
请执行 TEST-05：并行开发与集成测试。遵守项目根目录 AGENTS.md 中的项目约定、当前模式（preset persona）中的工作流规则，以及 workflow-tests/parallel/SPEC.md。

请使用 Agent Teams 共享任务板跟踪三个并行任务，并通过 DSH `subagent` 创建三名工人（不要使用 Codex 原生子代理或 shell 启动其他 AI）：
- stats-worker：工作树 test5-stats，实现 workflow-tests/parallel/stats.py 与 test_stats.py；
- text-worker：工作树 test5-text，实现 workflow-tests/parallel/text.py 与 test_text.py；
- formatting-worker：工作树 test5-format，实现 workflow-tests/parallel/formatting.py 与 test_formatting.py。

工人只修改自己在 SPEC.md 中拥有的文件；从当前 main 创建独立工作树，运行自己的测试并做本地提交；不 push、不合并、不删除工作树。工人完成后按工作流规则中的完成报告格式汇报，包括分支、基准/结果提交、修改文件以及真实测试命令和结果。

每个工人完成后，你必须用 DSH `read`/`glob` 检查实际文件和测试，在对应工作树里独立运行相应 unittest，并用 `workflow_record` 记录每个任务的决定（ACCEPTED 或 REWORK_REQUIRED）。发现问题时用 `send_message` 发回原工人，复核其修复后再记录。不要直接改业务代码。

三个任务全部接受后，把三个已审查分支合并到本地 main 并运行三个 unittest 以及：
  python3 workflow-tests/parallel/acceptance_check.py
确认输出 ACCEPTANCE_OK 后，用 `workflow_record` 记录最终接受并给出报告。如果 Codex 原生 shell 不能写 .git，不要绕过沙箱；按工作流规则（preset persona）的集成例外明确授权一个可信 DSH 工人完成本地合并，再由你独立复核。不要 push。
```
