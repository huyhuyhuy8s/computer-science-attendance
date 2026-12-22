import numpy as np
import pytest

from face_ai.quality import head_pose


def face(nose: tuple[float, float]) -> np.ndarray:
    """Eyes at (0, 0) and (100, 0), mouth at height 100."""
    return np.array([(0, 0), (100, 0), nose, (20, 100), (80, 100)], dtype=np.float32)


@pytest.mark.parametrize(
    ("nose", "expected"),
    [((50, 57), (0.0, 0.57)), ((71, 55), (0.21, 0.55)), ((30, 55), (-0.2, 0.55))],
)
def test_head_pose(nose: tuple[float, float], expected: tuple[float, float]) -> None:
    assert head_pose(face(nose)) == pytest.approx(expected, abs=1e-3)


def test_unusable_landmarks_mean_straight_ahead() -> None:
    assert head_pose(None) == (0.0, 0.5)
    assert head_pose(np.zeros((5, 2), dtype=np.float32)) == (0.0, 0.5)


@pytest.mark.parametrize("tilt", [-30, 15, 30])
def test_tilting_the_head_is_not_turning_it(tilt: float) -> None:
    t = np.deg2rad(tilt)
    turn = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]], dtype=np.float32)
    assert head_pose(face((71, 55)) @ turn) == pytest.approx((0.21, 0.55), abs=1e-3)
