"""Songs made from code, so the right BPM, intro and chorus are known exactly."""
import numpy as np

SR = 44100
NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate(
    ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}
CHORDS = {"C": "C E G", "G": "G B D", "Am": "A C E", "F": "F A C", "Dm": "D F A", "Em": "E G B"}
VERSE, CHORUS, BRIDGE = ["Am", "Em", "Dm", "Am"], ["F", "G", "C", "Am"], ["Dm", "Dm", "Em", "Em"]


def _tone(freq, n, kind="saw"):
    t = np.arange(n) / SR
    harmonics = range(1, 9) if kind == "saw" else [1]
    y = sum(np.sin(2 * np.pi * freq * h * t) / h for h in harmonics)
    env = np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / (0.01 * SR))
    return y * env


def make_song(bpm=128, layout=(("intro", 8), ("verse", 16), ("chorus", 8), ("verse", 16),
                               ("chorus", 8), ("bridge", 8), ("chorus", 8), ("outro", 4)),
              seed=0, voice=None):
    """Returns (mono audio, {"bpm", "intro_end", "chorus_start", "chorus_end"}). Layout is in bars."""
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = 4 * beat
    total = sum(b for _, b in layout)
    y = np.zeros(int(total * bar * SR) + SR)
    nb = int(beat * SR)
    t = np.arange(nb) / SR
    kick = np.sin(2 * np.pi * (50 * t + 8 * (1 - np.exp(-t * 30)))) * np.exp(-t * 9)
    hat = rng.normal(size=nb) * np.exp(-t * 60)
    snare = rng.normal(size=nb) * np.exp(-t * 18)
    melody = {"verse": ["A", "C", "A", "E"], "chorus": ["C", "E", "G", "E"]}
    marks, pos = {"bpm": bpm}, 0

    def add(at, sound, gain):
        i = int(at * SR)
        y[i:i + len(sound)] += gain * sound[:len(y) - i]

    for name, bars in layout:
        start = pos * bar
        if name == "chorus" and "chorus_start" not in marks:
            marks["chorus_start"], marks["chorus_end"] = start, start + bars * bar
        if name != "intro" and "intro_end" not in marks:
            marks["intro_end"] = start
        chords = {"chorus": CHORUS, "bridge": BRIDGE}.get(name, VERSE)
        for b in range(bars):
            at = start + b * bar
            for note in CHORDS[chords[b % 4]].split():
                add(at, _tone(NOTE[note] / 2, int(bar * SR)), 0.10 if name == "chorus" else 0.045)
            for k in range(4):
                add(at + k * beat, hat, 0.05)
                if name in ("verse", "chorus"):
                    add(at + k * beat, kick, 0.55 if name == "chorus" else 0.3)
                    if k % 2:
                        add(at + k * beat, snare, 0.2 if name == "chorus" else 0.08)
                if name in melody:
                    add(at + k * beat, _tone(NOTE[melody[name][(k + b) % 4]], int(beat * 0.9 * SR)),
                        0.10 if name == "chorus" else 0.05)
        if voice and name in voice:
            length = int(bars * bar * SR)
            line = np.resize(voice[name], length)
            add(start, line, 0.8 if name == "chorus" else 0.6)
        pos += bars
    return (y / np.abs(y).max() * 0.9).astype(np.float32), marks
