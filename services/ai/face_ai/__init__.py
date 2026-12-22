"""Face detection, head pose and embedding.

Code outside this package must only use the `FaceEngine` interface; never import InsightFace or
ONNX directly.
"""

from face_ai.engine import DetectedFace, FaceEngine, get_engine, model_version_for

__all__ = ["DetectedFace", "FaceEngine", "get_engine", "model_version_for"]
