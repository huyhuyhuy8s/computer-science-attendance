# The face service: face_ai + InsightFace behind a small HTTP API.

# Build stage: the full python image has gcc, needed to compile insightface.
FROM python:3.11 AS build
ENV PIP_NO_CACHE_DIR=1
WORKDIR /src
COPY pyproject.toml ./
COPY face_ai ./face_ai
RUN pip wheel --wheel-dir /wheels ".[insightface,server]"

# Runtime stage: slim, no compiler.
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
COPY --from=build /wheels /wheels
# insightface >= 1.0 depends on opencv-python, the GUI build of OpenCV, which needs libraries this
# slim image does not have. Swap it for the headless build of the same version, then import the AI
# stack so a broken image fails here instead of at runtime.
RUN pip install --no-index --find-links=/wheels /wheels/*.whl \
 && pip uninstall -y opencv-python opencv-python-headless \
 && pip install --no-index --find-links=/wheels opencv-python-headless \
 && rm -rf /wheels \
 && python -c "import cv2, onnxruntime; from insightface.app import FaceAnalysis"
# Create the mount point owned by `app`: a new named volume copies this ownership, otherwise it is
# root-owned and the model cannot be downloaded into it.
RUN useradd --create-home app && mkdir -p /home/app/.insightface && chown app /home/app/.insightface
USER app
WORKDIR /home/app
EXPOSE 8000
CMD ["uvicorn", "face_ai.server:app", "--host", "0.0.0.0", "--port", "8000"]
