"""Keeps the uploaded songs and their analysis on disk, outside git."""
import hashlib
import json
import re
from pathlib import Path

STORAGE = Path(__file__).resolve().parent.parent / "storage"
# Raise this when the analysis changes, so old results are computed again.
VERSION = 5


def song_id_for(data: bytes) -> str:
    """The same file always gets the same id, so it is analysed only once."""
    return hashlib.sha256(data).hexdigest()[:12]


def get_analysis(song_id: str) -> dict | None:
    if not re.fullmatch(r"[0-9a-f]{12}", song_id):
        return None
    path = STORAGE / song_id / f"analysis-v{VERSION}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(song_id: str, data: bytes, analysis: dict) -> None:
    folder = STORAGE / song_id
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "song").write_bytes(data)
    target = folder / f"analysis-v{VERSION}.json"
    temp = target.with_suffix(".tmp")
    temp.write_text(json.dumps(analysis, ensure_ascii=False), encoding="utf-8")
    temp.replace(target)


def audio_path(song_id: str) -> Path | None:
    path = STORAGE / song_id / "song"
    return path if re.fullmatch(r"[0-9a-f]{12}", song_id) and path.exists() else None
