"""POST /api/analyze. main.py adds it with app.include_router(audio_router)."""
from pathlib import PurePath

from fastapi import APIRouter, File, HTTPException, UploadFile

from . import store
from .analyze import analyze
from .loading import MAX_BYTES, AudioError

router = APIRouter(prefix="/api")


# Not async on purpose: FastAPI then runs it in a thread and the server stays responsive.
@router.post("/analyze")
def analyze_song(file: UploadFile = File(...)) -> dict:
    data = file.file.read(MAX_BYTES + 1)
    song_id = store.song_id_for(data)
    title = PurePath((file.filename or "").replace("\\", "/")).stem.strip()[:120] or "Piesă fără titlu"
    known = store.get_analysis(song_id)
    if known and not known.get("warnings"):  # an incomplete analysis is tried again
        return {**known, "title": title}
    try:
        result = analyze(data, song_id, title)
    except AudioError as e:
        raise HTTPException(e.status, {"code": e.code, "message": e.message}) from e
    store.save(song_id, data, result)
    return result
