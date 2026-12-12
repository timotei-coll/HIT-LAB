"""Turns a song into the JSON described in API.md, section 1."""
import logging
import threading
from concurrent.futures import ThreadPoolExecutor

import librosa
import numpy as np
import soxr

from . import gemini, models, structure
from .loading import SR as FULL_SR, load_song

log = logging.getLogger("hitlab.audio")
# One song at a time: the models barely fit in memory on their own.
_lock = threading.Lock()
# How close the second answer must be to the first for the song to be "between" them.
GENRE_CLOSE, MOOD_CLOSE = 0.6, 0.75
# How much Gemini counts, when it answers. It hears moods better than we do.
GEMINI_GENRE, GEMINI_MOOD = 0.5, 0.67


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

    with _lock, ThreadPoolExecutor(1) as online:
        mono_full = stereo.mean(0)
        second_opinion = online.submit(gemini.ask, mono_full)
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
        active = structure.voice_activity(vocals, y)
        words = attempt("Whisper", "Începutul versurilor este estimat doar după voce.",
                        lambda: models.sung_words(stems["vocals"], max(0, (structure.first_voice(active) or 0) - 0.5))
                        ) if active is not None else None
        del stems

        grid = structure.build_grid(y, vocals, structure.bar_times(beats, downbeats, duration), active)
        no_chorus = structure.surely_no_chorus(grid, words)
        chorus = None if no_chorus else structure.find_chorus(grid)
        # The chorus is chosen first: a wrong one must not cut the intro short.
        voice_start = structure.find_intro_end(grid, active, None, words, parts)
        chorus, chorus_sure = (None, False) if no_chorus else structure.choose_chorus(
            chorus, parts, voice_start, duration)
        has_chorus = False if no_chorus else True if chorus else None
        heard = second_opinion.result()
        if heard:
            chorus, chorus_sure, has_chorus = gemini.settle_chorus(
                chorus, chorus_sure, no_chorus, heard, grid.times)
        intro_end = structure.find_intro_end(grid, active, chorus[0] if chorus else None, words, parts)
        tempo = structure.tempo_from_beats(beats)

        tags = attempt("CLAP", "Genul și starea piesei nu au putut fi estimate.",
                       lambda: models.genre_and_mood(mono_full, words))

    genres, moods = tags or (None, None)
    if heard:
        genres = gemini.blend(genres, heard["genre"], GEMINI_GENRE) if genres else heard["genre"]
        moods = gemini.blend(moods, heard["mood"], GEMINI_MOOD) if moods else heard["mood"]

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
        "has_chorus": has_chorus,
        "drops": [round(d, 2) for d in structure.find_drops(grid)],
        "genre": max(genres, key=genres.get) if genres else None,
        "genres": models.leading(genres, GENRE_CLOSE) if genres else None,
        "genre_scores": rounded(genres),
        "mood": max(moods, key=moods.get) if moods else None,
        "moods": models.leading(moods, MOOD_CLOSE) if moods else None,
        "mood_scores": rounded(moods),
        "repetition": round(structure.repetition(grid), 3),
        "gemini_used": heard is not None,
        "clips": heard["clips"] if heard else None,  # ideas for HitTok
        "trend": heard["trend"] if heard else None,
        "warnings": warnings,
    }
