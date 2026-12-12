"""Reads an uploaded song and rejects files we cannot analyse."""
import io

import numpy as np
import soundfile as sf
import soxr

SR = 44100
MAX_BYTES = 30 * 1024 * 1024
MAX_SECONDS = 600
MIN_SECONDS = 10


class AudioError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def load_song(data: bytes) -> np.ndarray:
    """Returns the song as float32, shape (2, samples), at 44.1 kHz."""
    if len(data) > MAX_BYTES:
        raise AudioError(413, "file_too_large", "Fișierul trece de 30 MB. Încarcă un MP3 mai mic.")
    try:
        with sf.SoundFile(io.BytesIO(data)) as f:
            if f.frames / f.samplerate > MAX_SECONDS:
                raise AudioError(413, "file_too_large", "Piesa trece de 10 minute. Încarcă una mai scurtă.")
            # The header can lie about the length, so never read past the limit.
            y = f.read(MAX_SECONDS * f.samplerate, dtype="float32", always_2d=True)
            sr = f.samplerate
    except (sf.LibsndfileError, RuntimeError, ZeroDivisionError) as e:
        raise AudioError(400, "bad_audio", "Fișierul nu poate fi citit ca muzică. Încarcă un MP3 sau un WAV.") from e

    if len(y) < MIN_SECONDS * sr:
        raise AudioError(400, "bad_audio", "Piesa are sub 10 secunde. Încarcă piesa întreagă.")
    if not np.isfinite(y).all() or np.abs(y).max() < 1e-3:
        raise AudioError(400, "bad_audio", "Fișierul nu are sunet. Verifică exportul piesei.")
    if sr != SR:
        y = soxr.resample(y, sr, SR)
    y = y[:, :2] if y.shape[1] >= 2 else np.repeat(y, 2, axis=1)
    return np.ascontiguousarray(y.T, dtype=np.float32)
