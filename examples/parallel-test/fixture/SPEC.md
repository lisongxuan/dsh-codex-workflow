# Parallel workflow test fixture (TEST-05)

This fixture is used only for the DSH Codex -> DeepSeek parallel workflow test.
Implement three small, independent Python modules with the standard library.
Each module is owned by one worker; do not edit another worker's files.

## Module ownership and files

| Worker | Owned files |
| --- | --- |
| stats worker | `stats.py`, `test_stats.py` |
| text worker | `text.py`, `test_text.py` |
| formatting worker | `formatting.py`, `test_formatting.py` |

Do not modify `SPEC.md`, `acceptance_check.py`, `.gitignore`, or any other
worker's files.

## Required interfaces

### `stats.py`

- `mean(values)`: return the arithmetic mean as a float. Raise `ValueError` for
  an empty input.
- `median(values)`: return the median as a float after sorting. Raise
  `ValueError` for an empty input. For an even number of values, average the
  two middle values.

### `text.py`

- `normalize_spaces(text)`: strip leading/trailing whitespace and collapse every
  run of whitespace to one ASCII space.
- `word_count(text)`: return the number of whitespace-separated words; an empty
  or whitespace-only string returns `0`.

### `formatting.py`

- `format_summary(mean_value, word_count)`: return exactly
  `mean={mean_value:.2f}; words={word_count}`.

## Testing and commits

Write `unittest` tests in your own `test_*.py` file. Cover normal, boundary and
documented error cases. Run this command from the worktree root:

```sh
python3 -m unittest discover -s workflow-tests/parallel -p 'test_stats.py' -v
```

Use the matching test filename for your task. Do not run `acceptance_check.py`
until the lead has merged all modules.

Make one local commit on your task branch after the tests pass. Do not push,
merge, or modify the main worktree. Report the branch, base commit, result
commit, changed files, and the exact test command and result.
