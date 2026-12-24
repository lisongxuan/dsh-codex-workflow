"""Small text helpers for the TEST-05 parallel workflow fixture."""


def normalize_spaces(text: str) -> str:
    """Strip surrounding whitespace and collapse each whitespace run to ' '."""
    return " ".join(text.split())


def word_count(text: str) -> int:
    """Return the number of whitespace-separated words (0 if none)."""
    return len(text.split())
