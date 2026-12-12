"""A second opinion from Gemini, over the internet: genre, mood and the first chorus.

Optional. Without a key, without internet or past the limit of songs, ask() returns None
and the analysis uses only our own models.
"""
import base64
import io
import json
import logging
import math
import os
import time
from pathlib import Path

import httpx
import numpy as np
import soundfile as sf
import soxr

from .loading import SR
from .store import STORAGE

log = logging.getLogger("hitlab.audio")
MODEL = "gemini-4-hydrogen"
MAX_SONGS = 100  # about 2 cents each; a brake on the cost
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
COUNTER = STORAGE / "gemini-songs.txt"
GENRES = ("pop", "trap", "manele", "dance", "rock", "populara", "other")
MOODS = ("happy", "sad", "party", "romantic", "aggressive", "calm")
PROMPT = """Listen to this whole song from the Romanian market. Judge only what you hear, the music and the Romanian or English lyrics. Do not try to identify the song.
genre codes: pop; trap (also hip-hop and rap); manele (oriental Balkan ornaments, often accordion or synth solos); dance (club and electronic); rock; populara (traditional Romanian folk); other.
mood codes: happy; sad; party; romantic; aggressive; calm.
Give a probability for every code; each group sums to 1. Give the start in seconds of the first sung or rapped line of real lyrics (not shouts) and of the first full chorus. If the song truly has no chorus, has_chorus is false and chorus_start is -1."""


def _numbers(names):
    return {"type": "OBJECT", "properties": {n: {"type": "NUMBER"} for n in names}, "required": list(names)}


SCHEMA = {"type": "OBJECT",
          "properties": {"genre": _numbers(GENRES), "mood": _numbers(MOODS), "has_chorus": {"type": "BOOLEAN"},
                         "vocals_start": {"type": "NUMBER"}, "chorus_start": {"type": "NUMBER"}},
          "required": ["genre", "mood", "has_chorus", "vocals_start", "chorus_start"]}


def _key() -> str:
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key and ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "GEMINI_API_KEY":
                key = value
    return key.strip().strip("\"'")


def songs_used() -> int:
    try:
        return int(COUNTER.read_text())
    except (OSError, ValueError):
        return 0


def _as_mp3(mono: np.ndarray) -> bytes:
    """Encoded again, so the title and the artist hidden in the file are not sent."""
    f = io.BytesIO()
    sf.write(f, np.clip(soxr.resample(mono, SR, 32000), -1, 1), 32000, format="MP3")
    return f.getvalue()


def _scores(raw: dict, names) -> dict:
    values = {n: max(float(raw[n]), 0.0) for n in names}
    total = sum(values.values())
    if not math.isfinite(total) or total <= 0:
        raise ValueError("no usable scores")
    return {n: v / total for n, v in values.items()}


def read_answer(answer: dict, duration: float) -> dict:
    """Checks the answer: the model may return anything."""
    start = float(answer["chorus_start"])
    return {"genre": _scores(answer["genre"], GENRES), "mood": _scores(answer["mood"], MOODS),
            "has_chorus": bool(answer["has_chorus"]),
            "chorus_start": start if answer["has_chorus"] and 0 <= start < duration - 5 else None}


def ask(mono: np.ndarray) -> dict | None:
    key = _key()
    if not key:
        return None
    if songs_used() >= MAX_SONGS:
        log.warning("Gemini limit of %d songs reached, using only our own models", MAX_SONGS)
        return None
    try:
        body = {"contents": [{"parts": [{"inline_data": {"mime_type": "audio/mp3",
                                                          "data": base64.b64encode(_as_mp3(mono)).decode()}},
                                        {"text": PROMPT}]}],
                "generationConfig": {"responseMimeType": "application/json", "responseSchema": SCHEMA}}
        for attempt in range(2):
            r = httpx.post(f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
                           headers={"x-goog-api-key": key}, json=body, timeout=httpx.Timeout(60, connect=5))
            if r.status_code not in (429, 500, 503) or attempt:
                break
            time.sleep(4)
        if r.status_code != 200:
            log.warning("Gemini answered %d, using only our own models", r.status_code)
            return None
        COUNTER.parent.mkdir(parents=True, exist_ok=True)
        COUNTER.write_text(str(songs_used() + 1))
        parts = r.json()["candidates"][0]["content"]["parts"]
        return read_answer(json.loads("".join(p.get("text", "") for p in parts if not p.get("thought"))),
                           len(mono) / SR)
    except Exception as e:  # whatever happens online, the analysis goes on
        log.warning("Gemini failed (%s), using only our own models", type(e).__name__)
        return None


def blend(ours: dict, theirs: dict, weight: float) -> dict:
    """Weighted average of two opinions, as logarithms. `weight` is the share of Gemini."""
    logs = np.array([(1 - weight) * math.log(max(ours[k], 0.01)) + weight * math.log(max(theirs[k], 0.01))
                     for k in ours])
    p = np.exp(logs - logs.max())
    return dict(zip(ours, (p / p.sum()).tolist()))


def settle_chorus(ours, sure: bool, surely_none: bool, theirs: dict, bars):
    """Returns (chorus, sure, has_chorus). Gemini decides only where our two methods disagree."""
    start = theirs["chorus_start"]
    if surely_none and not theirs["has_chorus"]:
        return None, False, False
    if start is None or (ours and sure):
        return ours, sure, True if ours else None
    if ours and abs(ours[0] - start) <= 3:
        return ours, True, True
    bars = np.asarray(bars)
    begin = float(bars[np.abs(bars - start).argmin()])
    length = ours[1] - ours[0] if ours else 16.0
    return (begin, min(begin + length, float(bars[-1]))), False, True
