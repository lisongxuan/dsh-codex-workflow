#!/usr/bin/env python3
"""Combined acceptance check for the TEST-05 parallel workflow fixture.

Run from the repository root after all three module branches are integrated.
"""

from formatting import format_summary
from stats import mean, median
from text import normalize_spaces, word_count


def main() -> None:
    numbers = [1, 2, 3, 4, 5]
    text = "  alpha\tbeta\n gamma  "

    assert mean(numbers) == 3.0
    assert median(numbers) == 3.0
    assert median([1, 2, 3, 4]) == 2.5
    assert normalize_spaces(text) == "alpha beta gamma"
    assert word_count(text) == 3
    assert format_summary(mean(numbers), word_count(text)) == "mean=3.00; words=3"

    for function in (mean, median):
        try:
            function([])
        except ValueError:
            pass
        else:
            raise AssertionError(f"{function.__name__}([]) must raise ValueError")

    print("ACCEPTANCE_OK")


if __name__ == "__main__":
    main()
