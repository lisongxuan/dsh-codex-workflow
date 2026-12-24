"""Summary formatting helpers."""


def format_summary(mean_value, word_count):
    """Return ``mean=<mean to 2 decimals>; words=<word count>``."""
    return f"mean={mean_value:.2f}; words={word_count}"
