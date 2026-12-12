"""Gemini is optional: the analysis must survive whatever it does. Nothing here goes online."""
import numpy as np
import pytest

from audio import gemini

SONG = np.sin(np.arange(44100 * 12) / 20).astype(np.float32) * 0.5
BARS = np.arange(0, 180, 2.0)


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    monkeypatch.setattr(gemini, "COUNTER", tmp_path / "n.txt")
    monkeypatch.setattr(gemini, "ENV_FILE", tmp_path / ".env")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(gemini.time, "sleep", lambda s: None)


def answer(**changes):
    return {"genre": dict.fromkeys(gemini.GENRES, 1), "mood": dict.fromkeys(gemini.MOODS, 1),
            "has_chorus": True, "vocals_start": 1, "chorus_start": 4, **changes}


def reply(monkeypatch, status, payload):
    calls = []

    def post(*args, **kwargs):
        calls.append(kwargs)
        if isinstance(payload, Exception):
            raise payload
        return gemini.httpx.Response(status, json=payload)

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(gemini.httpx, "post", post)
    return calls


def test_nothing_is_sent_without_a_key_or_past_the_limit(monkeypatch):
    calls = reply(monkeypatch, 200, {})
    monkeypatch.delenv("GEMINI_API_KEY")
    assert gemini.ask(SONG) is None
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    gemini.COUNTER.write_text("100")
    assert gemini.ask(SONG) is None and not calls


@pytest.mark.parametrize("status, payload", [
    (429, {}), (500, {}), (403, {}), (200, {}), (200, {"candidates": [{"content": {"parts": [{"text": "nu stiu"}]}}]}),
    (0, gemini.httpx.ConnectError("no internet")), (0, gemini.httpx.ReadTimeout("slow"))])
def test_failures_are_ignored(monkeypatch, status, payload):
    reply(monkeypatch, status, payload)
    assert gemini.ask(SONG) is None


def test_good_answer_is_counted(monkeypatch):
    import json
    reply(monkeypatch, 200, {"candidates": [{"content": {"parts": [{"text": json.dumps(answer())}]}}]})
    result = gemini.ask(SONG)
    assert result["chorus_start"] == 4 and sum(result["genre"].values()) == pytest.approx(1)
    assert gemini.songs_used() == 1


def test_clip_ideas_are_checked():
    clip = {"scene": "tractor", "time": "day", "before": "a", "after": "b", "post": "c", "comments": ["d"]}
    assert gemini.read_answer(answer(clips=[clip] * 3, trend="Trend"), 180)["clips"][0]["scene"] == "tractor"
    for bad in (None, [], [clip], [{**clip, "scene": "racheta"}] * 3, [{**clip, "before": ""}] * 3):
        assert gemini.read_answer(answer(clips=bad), 180)["clips"] is None


def test_times_outside_the_song_are_dropped():
    assert gemini.read_answer(answer(chorus_start=500), 180)["chorus_start"] is None
    assert gemini.read_answer(answer(has_chorus=False, chorus_start=-1), 180)["chorus_start"] is None


def test_chorus_is_settled_together():
    at = lambda t: {"has_chorus": t is not None, "chorus_start": t}
    assert gemini.settle_chorus((48, 64), True, False, at(20), BARS) == ((48, 64), True, True)
    assert gemini.settle_chorus((48, 64), False, False, at(47), BARS) == ((48, 64), True, True)
    assert gemini.settle_chorus((48, 64), False, False, at(20.4), BARS) == ((20, 36), False, True)
    assert gemini.settle_chorus((48, 64), False, False, at(None), BARS) == ((48, 64), False, True)
    assert gemini.settle_chorus(None, False, True, at(None), BARS) == (None, False, False)
    assert gemini.settle_chorus(None, False, False, at(None), BARS) == (None, False, None)
