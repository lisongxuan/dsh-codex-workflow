# Parallel-test smoke fixture

This directory contains a small three-worker workflow fixture from the verification runs:

- `fixture/` — what a target project should receive: `SPEC.md`, `acceptance_check.py` and `.gitignore`.
- `reference/` — one completed implementation and its unit tests, for comparison or for checking the fixture.
- `prompt.md` — a sample Lead prompt.

## Try it

1. Create a scratch Git project and copy the contents of `fixture/` into its `workflow-tests/parallel/` directory.
2. Copy `../../templates/AGENTS.md` to the scratch project root as project conventions (it no longer contains the Lead/Worker workflow rules; those ship in the preset personas from preset 1.2.0). If the installed preset is still 1.1.0 or earlier, use the generated `../../templates/AGENTS.compat.md` instead. Commit both.
3. Start a new Lead session in that project with **Codex 主控模式** and an available Codex ACP model (Agent Teams is recommended).
4. Send the prompt from `prompt.md`.
5. Expect three DSH workers to implement `stats.py`, `text.py`, `formatting.py` and their unittest files in separate worktrees, each with a local commit. The Lead should independently check them, record decisions with `workflow_record`, integrate them, and run the acceptance script.

The generated persona from preset `1.2.0` has only been covered by generator and unit checks in this repository; no live DSH session smoke test was run for the generated personas yet. Running this smoke fixture is the suggested runtime verification after reloading the updated preset.

Expected end state: the three unit-test files pass and:

```sh
python3 workflow-tests/parallel/acceptance_check.py
```

prints:

```text
ACCEPTANCE_OK
```

## Check the reference files directly

From the repository root:

```sh
PYTHONPATH=examples/parallel-test/reference \
  python3 examples/parallel-test/fixture/acceptance_check.py

python3 -m unittest discover -s examples/parallel-test/reference \
  -p 'test_*.py' -v
```

The reference worker code and tests are intentionally kept separate from the fixture so that the fixture remains an unimplemented task.

Note: the failure discovery earlier in this workflow included an operator-authored bug in the acceptance fixture (an arithmetic mean expectation). The fixture here is the corrected version.
