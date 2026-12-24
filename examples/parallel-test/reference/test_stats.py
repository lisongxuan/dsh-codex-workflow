"""Unit tests for stats.py."""

import unittest

from stats import mean, median


class MeanTests(unittest.TestCase):
    def test_mean_returns_float_for_ints(self):
        result = mean([1, 2, 3, 4, 4])
        self.assertEqual(result, 2.8)
        self.assertIsInstance(result, float)

    def test_mean_averages_all_values(self):
        self.assertEqual(mean([1, 2, 3, 4]), 2.5)

    def test_mean_supports_negative_and_float_values(self):
        self.assertEqual(mean([-2.5, 0.0, 2.5]), 0.0)
        self.assertEqual(mean([-3, -1]), -2.0)

    def test_mean_single_value_boundary(self):
        self.assertEqual(mean([7]), 7.0)

    def test_mean_accepts_tuple(self):
        self.assertEqual(mean((2, 4, 6)), 4.0)

    def test_mean_empty_raises_value_error(self):
        with self.assertRaises(ValueError):
            mean([])

    def test_mean_accepts_empty_iterator_and_raises_value_error(self):
        with self.assertRaises(ValueError):
            mean(iter(()))


class MedianTests(unittest.TestCase):
    def test_median_odd_count_after_sorting(self):
        result = median([9, 1, 5])
        self.assertEqual(result, 5.0)
        self.assertIsInstance(result, float)

    def test_median_even_count_averages_middle_values(self):
        result = median([4, 1, 3, 2])
        self.assertEqual(result, 2.5)
        self.assertIsInstance(result, float)

    def test_median_single_value_boundary(self):
        self.assertEqual(median([-4]), -4.0)

    def test_median_two_values_boundary(self):
        self.assertEqual(median([10, 2]), 6.0)

    def test_median_unsorted_with_duplicates(self):
        self.assertEqual(median([5, 4, 4, 9, 1]), 4.0)

    def test_median_accepts_tuple(self):
        self.assertEqual(median((3, 1, 2, 4)), 2.5)

    def test_median_empty_raises_value_error(self):
        with self.assertRaises(ValueError):
            median([])

    def test_median_accepts_empty_iterator_and_raises_value_error(self):
        with self.assertRaises(ValueError):
            median(iter(()))


if __name__ == "__main__":
    unittest.main()
