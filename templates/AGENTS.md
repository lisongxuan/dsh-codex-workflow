# Project Agent Conventions

<!--
This is a project-conventions template, not a workflow-rules file.
The generic, Lead and Worker workflow rules are part of the DSH preset
personas (`Codex 主控模式`, `ACP 主控模式`, `DSH 执行模式`), generated from
`templates/workflow-rules/`. Keep this file focused on this project's own
build, test, layout, ownership and review conventions.

Compatibility: preset versions up to 1.1.0 do not embed the workflow rules and
expect them in the project root `AGENTS.md`. While such a preset is installed,
use the generated `templates/AGENTS.compat.md` compatibility template (or merge
it with these project conventions) until the preset bundle is upgraded. Once
upgraded, remove the workflow contract from this project file and keep only the
project conventions below.
-->

## Scope and precedence

- This file defines project conventions only. It does not define Lead/Worker
  roles or workflow authority and cannot grant Lead authority to a Worker.
- These conventions do not override system, developer, or direct user
  instructions, or system safety requirements. If a project convention conflicts
  with a higher-priority instruction, follow the higher-priority instruction and
  report the conflict to the Lead.
- Follow the workflow rules supplied by the active DSH preset. Lead and Worker
  responsibilities, escalation, worktree/Git rules and the completion report are
  defined there, not in this file.

## Project overview

- Goal / scope: <!-- replace with a short project description -->
- Key constraints and non-goals: <!-- replace -->

## Repository layout and ownership

- Layout: <!-- key directories and what lives there -->
- Owned/generated files (do not edit by hand): <!-- replace -->
- Module or area owners (optional, for parallel work): <!-- replace -->

## Build, test and lint

- Setup: <!-- replace with the actual command(s) -->
- Focused test command: <!-- replace -->
- Full test suite: <!-- replace -->
- Lint / format / type-check: <!-- replace -->

These commands are project conventions; workers run the relevant ones and report
the actual commands and results instead of assuming they passed.

## Code and review conventions

- Language / style conventions: <!-- replace -->
- Error handling and logging expectations: <!-- replace -->
- Test expectations: <!-- replace with required coverage and fixtures -->
- Compatibility or API constraints: <!-- replace -->

## Commit and branch conventions

- Branch naming / worktree layout: <!-- replace, or say "use DSH worktree defaults" -->
- Commit message style: <!-- replace -->
- Files that must not be committed (secrets, local state): <!-- replace -->

## Environment and security constraints

- Required tools and versions: <!-- replace -->
- Secrets and credentials: keep them out of the repository and reports.
- Network / sandbox / approval constraints: <!-- replace -->
- How to report a project-specific conflict or blocker to the Lead: <!-- replace -->
