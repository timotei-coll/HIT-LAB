"""Turns a song into the JSON described in API.md, section 1."""
import logging
import threading

import librosa
import numpy as np
import soxr

from . import models, structure
from .loading import SR as FULL_SR, load_song

log = logging.getLogger("hitlab.audio")
# One song at a time: the models barely fit in memory on their own.
_lock = threading.Lock()


def analyze(data: bytes, song_id: str, title: str) -> dict:
    stereo = load_song(data)
    duration = stereo.shape[1] / FULL_SR
    warnings = []

    def attempt(name, message, run):
        try:
            return run()
        except Exception:
            log.exception("%s failed", name)
            warnings.append(message)
            return None

    with _lock:
        mono_full = stereo.mean(0)
        y = soxr.resample(mono_full, FULL_SR, structure.SR)

        tracked = attempt("Beat This!", "Bătăile sunt estimate cu metoda simplă.",
                          lambda: models.track_beats(mono_full))
        if tracked is None:
            _, beats = librosa.beat.beat_track(y=y, sr=structure.SR, units="time")
            downbeats = beats[::4]
        else:
            beats, downbeats = tracked

        stems = attempt("Demucs", "Vocea nu a putut fi separată. Intro-ul și refrenul sunt mai puțin sigure.",
                        lambda: models.separate_stems(stereo))
        vocals = soxr.resample(stems["vocals"], FULL_SR, structure.SR) if stems else None
        parts = attempt("All-In-One", "Refrenul a fost căutat cu o singură metodă. Verifică-l.",
                        lambda: models.song_parts(stems)) if stems else None
        words = attempt("Whisper", "Începutul versurilor este estimat doar după voce.",
                        lambda: models.sung_words(stems["vocals"])) if stems else None
        del stems

        active = structure.voice_activity(vocals, y)
        grid = structure.build_grid(y, vocals, structure.bar_times(beats, downbeats, duration), active)
        chorus = structure.find_chorus(grid)
        # The chorus is chosen first: a wrong one must not cut the intro short.
        voice_start = structure.find_intro_end(grid, active, None, words, parts)
        chorus, chorus_sure = structure.choose_chorus(chorus, parts, voice_start)
        intro_end = structure.find_intro_end(grid, active, chorus[0] if chorus else None, words, parts)
        tempo = structure.tempo_from_beats(beats)

        tags = attempt("CLAP", "Genul și starea piesei nu au putut fi estimate.",
                       lambda: models.genre_and_mood(mono_full))

    genres, moods = tags or (None, None)

    def rounded(scores):
        return {k: round(v, 3) for k, v in scores.items()} if scores else None

    return {
        "song_id": song_id,
        "title": title,
        "duration": round(duration, 2),
        "bpm": round(tempo, 1) if tempo else None,
        "beats": [round(float(b), 3) for b in beats],
        "energy": [round(float(e), 3) for e in structure.energy_per_second(y)],
        "intro_end": round(intro_end, 2),
        "chorus": {"start": round(chorus[0], 2), "end": round(chorus[1], 2)} if chorus else None,
        "chorus_sure": chorus_sure,
        "drops": [round(d, 2) for d in structure.find_drops(grid)],
        "genre": max(genres, key=genres.get) if genres else None,
        "genre_scores": rounded(genres),
        "mood": max(moods, key=moods.get) if moods else None,
        "mood_scores": rounded(moods),
        "repetition": round(structure.repetition(grid), 3),
        "warnings": warnings,
    }
