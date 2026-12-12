"""Slow check with all the AI models: python -m tests.full_check [voice folder] [songs...]

The voice folder needs verse.wav and chorus.wav (44.1 kHz, mono, spoken or sung).
"""
import io
import sys
import time
from pathlib import Path

import soundfile as sf

from audio.analyze import analyze
from tests.synth import SR, make_song


def show(name, data, truth=None):
    t = time.time()
    r = analyze(data, "0" * 12, name)
    print(f"\n{name}: {time.time() - t:.1f} s pentru {r['duration']:.0f} s de muzică")
    if truth:
        print(f"  corect: bpm {truth['bpm']}, intro {truth['intro_end']:.1f}, refren {truth['chorus_start']:.1f}-{truth['chorus_end']:.1f}")
    print(f"  găsit:  bpm {r['bpm']}, intro {r['intro_end']}, refren {r['chorus']}, drop-uri {r['drops']}")
    print(f"  gen {r['genre_scores']}\n  stare {r['mood_scores']}\n  repetitivitate {r['repetition']}, avertismente {r['warnings']}", flush=True)


if __name__ == "__main__":
    voice_dir, *songs = sys.argv[1:]
    voice = {n: sf.read(Path(voice_dir) / f"{n}.wav")[0] for n in ("verse", "chorus")}
    for bpm in (128, 95):
        song, truth = make_song(bpm=bpm, voice=voice)
        buffer = io.BytesIO()
        sf.write(buffer, song, SR, format="WAV")
        show(f"sintetic {bpm}", buffer.getvalue(), truth)
    for path in songs:
        show(Path(path).name, Path(path).read_bytes())
