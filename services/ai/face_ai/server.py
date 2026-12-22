"""HTTP service around the face engine, for the web app only (internal network, no sign-in).

It keeps nothing: a photo comes in, the faces found in it go out.
"""

from __future__ import annotations

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Body, FastAPI, HTTPException
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from face_ai.engine import get_engine, load_image

ENGINE = os.environ.get("FACE_ENGINE", "insightface")
MAX_BYTES = 10 * 1024 * 1024


class Face(BaseModel):
    bbox: tuple[float, float, float, float]
    quality: float
    yaw: float
    pitch: float
    embedding: list[float]


class Analysis(BaseModel):
    model_version: str
    width: int
    height: int
    faces: list[Face]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    get_engine(ENGINE)  # load (and on first start download) the model before taking requests
    yield


app = FastAPI(title="face", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"model_version": get_engine(ENGINE).model_version}


@app.post("/analyze")
def analyze(
    image: Annotated[bytes, Body(media_type="application/octet-stream")], selfie: bool = False
) -> Analysis:
    """Every face in a JPEG, PNG or HEIC. selfie: one close-up face, so a faster detector size."""
    if len(image) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    try:
        img = load_image(image)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "not a readable image") from exc
    engine = get_engine(ENGINE)
    return Analysis(
        model_version=engine.model_version,
        width=img.width,
        height=img.height,
        faces=[
            Face(
                bbox=f.bbox,
                quality=f.quality,
                yaw=f.yaw,
                pitch=f.pitch,
                embedding=f.embedding.tolist(),
            )
            for f in engine.analyze(img, single_face=selfie)
        ],
    )
