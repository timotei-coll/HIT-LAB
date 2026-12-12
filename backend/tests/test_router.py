"""The /api/analyze address, with the slow analysis replaced by a stand-in."""
import io

import numpy as np
import pytest
import soundfile as sf
from fastapi import FastAPI
from fastapi.testclient import TestClient

from audio import router, store


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "STORAGE", tmp_path)
    app = FastAPI()
    app.include_router(router.router)
    return TestClient(app)


def song_bytes():
    f = io.BytesIO()
    sf.write(f, np.sin(np.arange(44100 * 12) / 20) * 0.5, 44100, format="WAV")
    return f.getvalue()


def upload(client, data, name="Piesa mea.mp3"):
    return client.post("/api/analyze", files={"file": (name, data)})


def test_same_song_is_analysed_once(client, monkeypatch):
    calls = []

    def fake(data, song_id, title):
        calls.append(title)
        return {"song_id": song_id, "title": title, "warnings": []}

    monkeypatch.setattr(router, "analyze", fake)
    first, second = upload(client, song_bytes()).json(), upload(client, song_bytes(), "Alt nume.mp3").json()
    assert calls == ["Piesa mea"]
    assert first["song_id"] == second["song_id"] and second["title"] == "Alt nume"
    assert store.get_analysis(first["song_id"])["title"] == "Piesa mea"


def test_incomplete_analysis_is_tried_again(client, monkeypatch):
    calls = []
    monkeypatch.setattr(router, "analyze", lambda d, i, t: calls.append(1) or {"song_id": i, "warnings": ["x"]})
    upload(client, song_bytes()), upload(client, song_bytes())
    assert len(calls) == 2


def test_errors_follow_the_contract(client):
    r = upload(client, b"not music")
    assert r.status_code == 400 and r.json()["detail"]["code"] == "bad_audio"
    assert client.post("/api/analyze").status_code == 422


def test_unknown_or_unsafe_song_id():
    assert store.get_analysis("000000000000") is None
    assert store.get_analysis("../../secret") is None
