import unittest

from text import normalize_spaces, word_count


class NormalizeSpacesTests(unittest.TestCase):
    def test_trims_and_collapses_internal_whitespace(self):
        self.assertEqual(
            normalize_spaces("  alpha\tbeta\n gamma  "),
            "alpha beta gamma",
        )

    def test_already_normalized_text_is_unchanged(self):
        self.assertEqual(normalize_spaces("alpha beta gamma"), "alpha beta gamma")

    def test_single_word_with_no_whitespace(self):
        self.assertEqual(normalize_spaces("solo"), "solo")

    def test_collapses_multiple_spaces_to_one_ascii_space(self):
        self.assertEqual(normalize_spaces("a     b"), "a b")

    def test_mixed_whitespace_runs_become_single_ascii_space(self):
        result = normalize_spaces("\t a \n\r\n b \t ")
        self.assertEqual(result, "a b")
        self.assertNotIn("\t", result)
        self.assertNotIn("\n", result)

    def test_empty_string_returns_empty_string(self):
        self.assertEqual(normalize_spaces(""), "")

    def test_whitespace_only_returns_empty_string(self):
        self.assertEqual(normalize_spaces("   "), "")
        self.assertEqual(normalize_spaces("\t\n\r "), "")


class WordCountTests(unittest.TestCase):
    def test_counts_whitespace_separated_words(self):
        self.assertEqual(word_count("  alpha\tbeta\n gamma  "), 3)

    def test_single_word_is_one(self):
        self.assertEqual(word_count("solo"), 1)

    def test_multiple_spaces_do_not_create_empty_words(self):
        self.assertEqual(word_count("a     b"), 2)

    def test_empty_string_is_zero(self):
        self.assertEqual(word_count(""), 0)

    def test_whitespace_only_is_zero(self):
        self.assertEqual(word_count("   "), 0)
        self.assertEqual(word_count("\t\n\r "), 0)


if __name__ == "__main__":
    unittest.main()
