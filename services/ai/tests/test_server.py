import io
import os

import pytest

os.environ["FACE_ENGINE"] = "fake"

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from face_ai import server  # noqa: E402

client = TestClient(server.app)
RAW = {"content-type": "application/octet-stream"}


def photo(*colours: tuple[int, int, int]) -> bytes:
    """One face per coloured stripe (see FakeEngine)."""
    img = Image.new("RGB", (30 * len(colours) + 10, 40), "white")
    for i, c in enumerate(colours):
        img.paste(c, (10 + 30 * i, 0, 30 + 30 * i, 40))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def test_returns_each_face_with_an_embedding() -> None:
    r = client.post("/analyze", content=photo((200, 0, 0), (0, 0, 200)), headers=RAW)
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["model_version"], body["width"], body["height"]) == ("fake-1", 70, 40)
    assert [len(f["embedding"]) for f in body["faces"]] == [512, 512]


def test_no_face_is_an_empty_list() -> None:
    assert client.post("/analyze", content=photo(), headers=RAW).json()["faces"] == []


@pytest.mark.parametrize("data", [b"not an image", photo((1, 2, 3))[:60]])
def test_unreadable_images_are_refused(data: bytes) -> None:
    assert client.post("/analyze", content=data, headers=RAW).status_code == 422


def test_oversized_images_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(server, "MAX_BYTES", 10)
    assert client.post("/analyze", content=photo((1, 2, 3)), headers=RAW).status_code == 413
