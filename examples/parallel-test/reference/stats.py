"""Small statistics helpers for the TEST-05 parallel workflow fixture."""


def mean(values):
    """Return the arithmetic mean of ``values`` as a float.

    Raise ``ValueError`` when ``values`` is empty.
    """
    items = list(values)
    if not items:
        raise ValueError("mean() requires at least one value")
    return sum(items) / len(items)


def median(values):
    """Return the median of ``values`` as a float after sorting.

    Raise ``ValueError`` when ``values`` is empty. For an even number of
    values, return the average of the two middle values.
    """
    items = sorted(values)
    if not items:
        raise ValueError("median() requires at least one value")
    count = len(items)
    middle = count // 2
    if count % 2:
        return float(items[middle])
    return (items[middle - 1] + items[middle]) / 2.0
