from __future__ import annotations

import os
import shutil
import subprocess
import unittest
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[1]
RULES = ROOT / "templates/workflow-rules"
PROJECT_TEMPLATE = ROOT / "templates/AGENTS.md"
COMPAT_TEMPLATE = ROOT / "templates/AGENTS.compat.md"
PRESET_PATCH = ROOT / "bundles/dsh-codex-workflow-preset/cordis.patch.yml"
CHECK_SCRIPT = ROOT / "scripts/render-workflow-personas.mjs"
NODE = (
    os.environ.get("NODE")
    or shutil.which("node")
    or "/var/apps/nodejs_v24/target/bin/node"
)


def flat(text: str) -> str:
    """Collapse line wrapping so prose assertions do not depend on line breaks."""
    return " ".join(text.split())


COMMON_MARKERS = (
    "## Shared workflow contract",
    "### Identify your role from the session",
    "### Escalation and consultation",
    "### Context and token economy",
    "### Agent Teams notes (DSH 0.3.0-rc.2)",
    "### Workflow guard and ledger",
    "### Worktree and Git rules",
    "### Task assignment contract",
)


class WorkflowYamlLoader(yaml.SafeLoader):
    """SafeLoader that accepts the workflow bundle's !!js scalar tag."""


def _js_scalar(loader: WorkflowYamlLoader, node: yaml.Node) -> str:
    return loader.construct_scalar(node)


WorkflowYamlLoader.add_constructor("tag:yaml.org,2002:js", _js_scalar)


class WorkflowRulesTests(unittest.TestCase):
    def personas(self):
        document = yaml.load(PRESET_PATCH.read_text(encoding="utf-8"), Loader=WorkflowYamlLoader)
        personas = {}
        for entry in document[0]["insert"]:
            preset_id = entry["config"]["id"]
            persona = next(
                plugin
                for plugin in entry["config"]["plugins"]
                if plugin["id"] == "persona"
            )
            self.assertIsInstance(persona["config"]["prefix"], str)
            personas[preset_id] = persona["config"]["prefix"]
        return personas

    def test_rule_sources_are_split_into_common_lead_and_worker(self):
        self.assertEqual(
            sorted(path.name for path in RULES.glob("*.md")),
            ["common.md", "lead.md", "worker.md"],
        )
        common = (RULES / "common.md").read_text(encoding="utf-8")
        lead = (RULES / "lead.md").read_text(encoding="utf-8")
        worker = (RULES / "worker.md").read_text(encoding="utf-8")
        for marker in COMMON_MARKERS:
            self.assertIn(marker, common)
        self.assertIn("## Lead responsibilities", lead)
        self.assertNotIn("## Worker responsibilities", lead)
        self.assertIn("## Worker responsibilities", worker)
        self.assertIn("## Completion report", worker)
        self.assertNotIn("## Lead responsibilities", worker)

        # Preserve key intent from the original workflow contract.
        self.assertIn("Decide how many workers the task needs", flat(lead))
        self.assertIn("proactively run multiple workers in parallel", flat(lead))
        self.assertIn("Return defects to the original worker", flat(lead))
        self.assertIn("never guess a model", flat(lead))
        self.assertIn("list_subagent_models", flat(lead))
        self.assertIn("Do not create agents", flat(worker))
        self.assertIn("Do not weaken, delete or skip valid tests", flat(worker))
        self.assertIn("workflow_record", flat(common))
        self.assertIn("subagent_fork", flat(common))
        self.assertIn("After two materially different failed approaches", flat(common))

    def test_all_three_personas_are_generated_from_the_shared_sources(self):
        common = (RULES / "common.md").read_text(encoding="utf-8").strip()
        lead = (RULES / "lead.md").read_text(encoding="utf-8").strip()
        worker = (RULES / "worker.md").read_text(encoding="utf-8").strip()
        personas = self.personas()
        self.assertEqual(
            sorted(personas),
            ["acp-dsh-lead", "codex-dsh-lead", "dsh-worker"],
        )

        for preset_id in ("codex-dsh-lead", "acp-dsh-lead"):
            persona = personas[preset_id]
            self.assertTrue(persona.startswith("You are the LEAD orchestrator"))
            self.assertIn(common, persona)
            self.assertIn(lead, persona)
            self.assertNotIn(worker, persona)
            self.assertIn("list_subagent_models", persona)
            self.assertIn("acp-qoder", persona)
            self.assertIn("omit reasoning_effort", persona)
            self.assertNotIn("dsh-acp:current-config", persona)
        self.assertIn("Qoder CLI", personas["acp-dsh-lead"].splitlines()[0])
        self.assertIn(
            "Do not use the CLI's own subagents",
            personas["acp-dsh-lead"],
        )

        worker_persona = personas["dsh-worker"]
        self.assertTrue(worker_persona.startswith("You are a WORKER"))
        self.assertIn(common, worker_persona)
        self.assertIn(worker, worker_persona)
        self.assertNotIn("## Lead responsibilities", worker_persona)

    def test_personas_do_not_contain_strict_interpolation_braces(self):
        for preset_id, persona in self.personas().items():
            with self.subTest(preset=preset_id):
                self.assertNotIn("{{", persona)

    def test_precedence_never_lets_project_rules_override_system_safety(self):
        common = (RULES / "common.md").read_text(encoding="utf-8")
        self.assertIn(
            "These rules do not override system, developer, or direct user instructions, or system safety requirements.",
            flat(common),
        )
        self.assertIn("they cannot override those higher-priority", flat(common))
        for preset_id, persona in self.personas().items():
            with self.subTest(preset=preset_id):
                self.assertIn(
                    "do not override system, developer, or direct user instructions",
                    persona,
                )
                self.assertIn("system safety requirements", persona)

    def test_project_agents_template_contains_only_project_conventions(self):
        template = PROJECT_TEMPLATE.read_text(encoding="utf-8")
        for forbidden in (
            "## Lead responsibilities",
            "## Worker responsibilities",
            "## Shared workflow contract",
            "## Completion report",
            "workflow_record",
        ):
            self.assertNotIn(forbidden, template)
        self.assertIn("This file defines project conventions only", template)
        self.assertIn("## Scope and precedence", template)
        self.assertIn("## Build, test and lint", template)
        self.assertIn("templates/AGENTS.compat.md", template)
        self.assertIn("templates/workflow-rules/", template)
        self.assertIn("cannot grant Lead authority to a Worker", flat(template))
        self.assertIn(
            "do not override system, developer, or direct user instructions, or system safety requirements",
            flat(template),
        )

    def test_compatibility_template_keeps_the_full_legacy_contract(self):
        compat = COMPAT_TEMPLATE.read_text(encoding="utf-8")
        for source in ("common.md", "lead.md", "worker.md"):
            self.assertIn((RULES / source).read_text(encoding="utf-8").strip(), compat)
        self.assertNotIn("{{", compat)
        self.assertIn("Compatibility template for preset versions up to 1.1.0", compat)
        self.assertIn("do not override system, developer, or user instructions", flat(compat))

    def test_committed_personas_and_compatibility_template_pass_check(self):
        result = subprocess.run(
            [NODE, str(CHECK_SCRIPT), "--check"],
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("up to date", result.stdout)


if __name__ == "__main__":
    unittest.main()
