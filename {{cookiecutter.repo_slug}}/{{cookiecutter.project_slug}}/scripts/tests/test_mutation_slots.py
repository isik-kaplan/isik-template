"""Mutants running at once each get a database and a bucket of their own: sharing one reads as a kill."""

from conftest import _claim_a_slot


def test_no_two_mutants_running_at_once_hold_the_same_slot():
    first, second, third = (_claim_a_slot() for _ in range(3))

    assert len({slot for slot, _ in (first, second, third)}) == 3
    second[1].close()
    freed, lock = _claim_a_slot()
    assert freed == second[0]
    for held in (first[1], third[1], lock):
        held.close()
