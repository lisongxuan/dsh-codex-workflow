from __future__ import annotations

import copy
import os
import shutil
import unittest
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[1]
PRESET_PATCH = ROOT / "bundles/dsh-codex-workflow-preset/cordis.patch.yml"
QODER_AGENT_SNIPPET = ROOT / "config-snippets/acp-qoder-agent.example.yml"
DEFAULT_SUBAGENT_SNIPPET = ROOT / "config-snippets/subagent-model-settings.example.yml"
GENERATOR = ROOT / "scripts/render-qoder-subagent-settings.mjs"
NODE = (
    os.environ.get("NODE")
    or shutil.which("node")
    or "/var/apps/nodejs_v24/target/bin/node"
)


class WorkflowYamlLoader(yaml.SafeLoader):
    """SafeLoader that accepts the workflow bundle's !!js scalar tag."""


def _js_scalar(loader: WorkflowYamlLoader, node: yaml.Node) -> str:
    return loader.construct_scalar(node)


WorkflowYamlLoader.add_constructor("tag:yaml.org,2002:js", _js_scalar)


def load_yaml(path: Path):
    return yaml.load(path.read_text(encoding="utf-8"), Loader=WorkflowYamlLoader)


def preset_entries():
    document = load_yaml(PRESET_PATCH)
    assert isinstance(document, list) and len(document) == 1
    insert = document[0]["insert"]
    assert isinstance(insert, list)
    return insert, {entry["id"]: entry for entry in insert}


def plugins_of(entry):
    return entry["config"]["plugins"]


def plugin_by_id(plugins, plugin_id):
    matches = [plugin for plugin in plugins if plugin["id"] == plugin_id]
    assert len(matches) == 1, f"expected exactly one {plugin_id}, got {len(matches)}"
    return matches[0]


class PresetConfigurationTests(unittest.TestCase):
    def test_acp_lead_preset_matches_codex_lead_tool_boundary(self):
        _, presets = preset_entries()
        codex = presets["preset-codex-dsh-lead"]["config"]
        acp = presets["preset-acp-dsh-lead"]["config"]

        self.assertEqual(acp["id"], "acp-dsh-lead")
        self.assertEqual(acp["name"], "ACP 主控模式")
        self.assertEqual(acp["order"], 21)
        self.assertEqual(presets["preset-dsh-worker"]["config"]["order"], 22)
        self.assertIn("Qoder", acp["description"])

        codex_plugins = plugins_of(presets["preset-codex-dsh-lead"])
        acp_plugins = plugins_of(presets["preset-acp-dsh-lead"])
        self.assertEqual(
            [(plugin["id"], plugin["name"]) for plugin in codex_plugins],
            [(plugin["id"], plugin["name"]) for plugin in acp_plugins],
        )

        # Every tool and composer except the persona must have identical
        # configuration, so the ACP lead inherits the same DSH tool boundary.
        codex_without_persona = [
            {**plugin, "config": copy.deepcopy(plugin.get("config"))}
            for plugin in codex_plugins
            if plugin["id"] != "persona"
        ]
        acp_without_persona = [
            {**plugin, "config": copy.deepcopy(plugin.get("config"))}
            for plugin in acp_plugins
            if plugin["id"] != "persona"
        ]
        self.assertEqual(codex_without_persona, acp_without_persona)

        for config in (codex, acp):
            plugins = config["plugins"]
            fs_tool = plugin_by_id(plugins, "tool-fs")
            self.assertEqual(
                fs_tool["config"],
                {"write": False, "edit": False, "applyPatch": False},
            )
            delegation = plugin_by_id(plugins, "tool-subagent")["config"]
            self.assertEqual(delegation["provider"], "spawn")
            self.assertEqual(delegation["toolName"], "subagent")
            self.assertEqual(delegation["agentPreset"], "dsh-worker")
            self.assertIs(delegation["modelSelection"], True)
            self.assertIs(delegation["modelDiscovery"], True)
            self.assertEqual(
                delegation["agentOptions"],
                {
                    "provider": "opencode-go",
                    "model": "deepseek-v4.1-flash",
                    "reasoningEffort": "high",
                },
            )
            self.assertNotIn("allowedModels", delegation)

    def test_lead_personas_do_not_hardcode_the_current_config_route(self):
        _, presets = preset_entries()
        for preset_id in ("preset-codex-dsh-lead", "preset-acp-dsh-lead"):
            plugins = plugins_of(presets[preset_id])
            persona = plugin_by_id(plugins, "persona")["config"]["prefix"]
            self.assertIn("list_subagent_models", persona)
            self.assertIn("omit reasoning_effort", persona)
            self.assertIn("acp-qoder", persona)
            self.assertNotIn("dsh-acp:current-config", persona)

    def test_worker_preset_keeps_its_role_boundary(self):
        _, presets = preset_entries()
        worker = presets["preset-dsh-worker"]["config"]
        plugin_ids = [plugin["id"] for plugin in worker["plugins"]]
        self.assertIn("tool-bash", plugin_ids)
        self.assertIn("tool-fs", plugin_ids)
        self.assertIn("tool-subagent-control", plugin_ids)
        self.assertNotIn("tool-subagent", plugin_ids)

    def test_config_snippets_do_not_contain_a_guessed_qoder_model_route(self):
        for path in (PRESET_PATCH, QODER_AGENT_SNIPPET, DEFAULT_SUBAGENT_SNIPPET):
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("dsh-acp:current-config", text, str(path))
        self.assertFalse(
            (ROOT / "config-snippets/subagent-qoder-model-settings.example.yml").exists(),
            "the old placeholder/current-config allowedModels snippet must stay removed",
        )

    def test_default_subagent_snippet_remains_importable_with_deepseek_only(self):
        document = load_yaml(DEFAULT_SUBAGENT_SNIPPET)
        self.assertIsInstance(document, list)
        self.assertEqual(document[0]["id"], "subagent-model-selection-settings")
        config = document[0]["config"]
        self.assertIs(config["enabled"], True)
        self.assertEqual(
            config["allowedModels"],
            [{"provider": "opencode-go", "model": "deepseek-v4.1-flash"}],
        )
        self.assertEqual(
            config["defaultModel"],
            {"provider": "opencode-go", "model": "deepseek-v4.1-flash"},
        )

    def test_qoder_acp_agent_snippet_is_a_generic_profile(self):
        document = load_yaml(QODER_AGENT_SNIPPET)
        self.assertIsInstance(document, list)
        entry = document[0]
        self.assertEqual(entry["id"], "dsh-acp-adapter")
        self.assertEqual(entry["name"], "@zaimokuza/dsh-acp-adapter")
        agent = entry["config"]["agents"]["qoder"]
        self.assertEqual(agent["name"], "Qoder CLI")
        self.assertEqual(agent["command"], "/absolute/path/to/qoder")
        self.assertEqual(agent["args"], ["--acp"])
        self.assertEqual(agent["catalogId"], "qoder")
        self.assertEqual(agent["loginHint"], "qoder login")
        self.assertEqual(agent["env"], {})
        self.assertNotIn("runtime", agent)
        self.assertNotIn("QODER_PERSONAL_ACCESS_TOKEN", yaml.safe_dump(agent))
        self.assertNotIn("QODER_SERVICE_ACCOUNT_KEY", yaml.safe_dump(agent))

    def test_package_versions_are_bumped_for_the_workflow_rules_release(self):
        import json

        preset_package = json.loads(
            (ROOT / "bundles/dsh-codex-workflow-preset/package.json").read_text(encoding="utf-8")
        )
        guard_package = json.loads(
            (ROOT / "bundles/dsh-codex-workflow-guard/package.json").read_text(encoding="utf-8")
        )
        self.assertEqual(preset_package["version"], "1.2.0")
        self.assertEqual(guard_package["version"], "1.1.0")


class QoderSettingsGeneratorTests(unittest.TestCase):
    def run_generator(self, *args: str):
        import subprocess

        return subprocess.run(
            [NODE, str(GENERATOR), *args],
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=False,
        )

    def test_generator_requires_a_model_id(self):
        result = self.run_generator()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("--model is required", result.stderr)
        self.assertEqual(result.stdout, "")

    def test_generator_rejects_placeholders_and_invalid_ids(self):
        for value in ("<QODER_MODEL_ID>", "your-model-id", "replace-me", "auto extra", ""):
            with self.subTest(value=value):
                result = self.run_generator("--model", value)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(result.stdout, "")

    def test_generator_output_parses_and_keeps_the_default_worker_route(self):
        result = self.run_generator("--model", "auto")
        self.assertEqual(result.returncode, 0, result.stderr)
        document = yaml.safe_load(result.stdout)
        self.assertIsInstance(document, list)
        entry = document[0]
        self.assertEqual(entry["id"], "subagent-model-selection-settings")
        config = entry["config"]
        self.assertIs(config["enabled"], True)
        self.assertEqual(
            config["allowedModels"],
            [
                {"provider": "opencode-go", "model": "deepseek-v4.1-flash"},
                {"provider": "acp-qoder", "model": "auto"},
            ],
        )
        self.assertEqual(
            config["defaultModel"],
            {"provider": "opencode-go", "model": "deepseek-v4.1-flash"},
        )

    def test_generator_supports_equals_form_and_provider_override(self):
        result = self.run_generator("--model=vendor/model:key", "--provider=acp-qoder-custom")
        self.assertEqual(result.returncode, 0, result.stderr)
        config = yaml.safe_load(result.stdout)[0]["config"]
        self.assertEqual(
            config["allowedModels"][1],
            {"provider": "acp-qoder-custom", "model": "vendor/model:key"},
        )

    def test_generator_keeps_yaml_ambiguous_model_ids_as_strings(self):
        # YAML 1.1/1.2 treat these plain scalars as booleans, null or numbers.
        # The generated fragment must quote them so PyYAML and DSH read the
        # exact string model id back.
        for model in ("true", "false", "null", "~", "123", "1.5", "on", "off", "yes", "no", "0x10"):
            with self.subTest(model=model):
                result = self.run_generator("--model", model)
                self.assertEqual(result.returncode, 0, result.stderr)
                parsed = yaml.safe_load(result.stdout)
                allowed = parsed[0]["config"]["allowedModels"]
                self.assertEqual(allowed[1], {"provider": "acp-qoder", "model": model})
                self.assertIsInstance(allowed[1]["model"], str)
                self.assertEqual(allowed[1]["model"], model)

    def test_generator_quotes_ambiguous_provider_override(self):
        result = self.run_generator("--model", "auto", "--provider", "on")
        self.assertEqual(result.returncode, 0, result.stderr)
        parsed = yaml.safe_load(result.stdout)
        allowed = parsed[0]["config"]["allowedModels"]
        self.assertEqual(allowed[1], {"provider": "on", "model": "auto"})
        self.assertIsInstance(allowed[1]["provider"], str)


if __name__ == "__main__":
    unittest.main()
