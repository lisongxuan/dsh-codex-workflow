"""Tests for formatting.format_summary."""

import unittest

from formatting import format_summary


class FormatSummaryTests(unittest.TestCase):
    def test_acceptance_value(self):
        self.assertEqual(format_summary(3.0, 3), "mean=3.00; words=3")

    def test_zero_values(self):
        self.assertEqual(format_summary(0.0, 0), "mean=0.00; words=0")

    def test_rounds_to_two_decimals(self):
        self.assertEqual(format_summary(1.239, 12), "mean=1.24; words=12")
        self.assertEqual(format_summary(1.231, 12), "mean=1.23; words=12")

    def test_negative_mean(self):
        self.assertEqual(format_summary(-1.236, 5), "mean=-1.24; words=5")
        self.assertEqual(format_summary(-0.004, 0), "mean=-0.00; words=0")

    def test_integer_mean_formatted_with_two_decimals(self):
        self.assertEqual(format_summary(7, 1), "mean=7.00; words=1")

    def test_large_and_boundary_counts(self):
        self.assertEqual(format_summary(123456.789, 1234567), "mean=123456.79; words=1234567")
        self.assertEqual(format_summary(-123456.789, 100), "mean=-123456.79; words=100")

    def test_exact_output_has_no_extra_characters(self):
        result = format_summary(2.5, 42)
        self.assertEqual(result, "mean=2.50; words=42")
        self.assertEqual(len(result), len("mean=2.50; words=42"))


if __name__ == "__main__":
    unittest.main()
