"""Energy, tempo, intro, chorus, drops and repetition, measured from the sound."""
from dataclasses import dataclass

import librosa
import numpy as np

SR = 22050
HOP = 512


def _smooth(x: np.ndarray, n: int) -> np.ndarray:
    if n <= 1:
        return x
    pad = np.pad(x, (n // 2, n - 1 - n // 2), mode="edge")
    return np.convolve(pad, np.ones(n) / n, mode="valid")


def _scale(x: np.ndarray) -> np.ndarray:
    span = x.max() - x.min()
    return (x - x.min()) / span if span > 1e-9 else np.zeros_like(x)


def energy_per_second(y: np.ndarray) -> np.ndarray:
    """One value per full second: loudness (70%) and how many new sounds start (30%)."""
    n = len(y) // SR
    loud = np.sqrt((y[:n * SR].reshape(n, SR) ** 2).mean(1))
    onset = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP)
    second = (librosa.frames_to_time(np.arange(len(onset)), sr=SR, hop_length=HOP)).astype(int)
    busy = np.array([onset[second == s].mean() if (second == s).any() else 0.0 for s in range(n)])
    e = 0.7 * loud / (loud.max() + 1e-9) + 0.3 * busy / (busy.max() + 1e-9)
    return e / (e.max() + 1e-9)


def tempo_from_beats(beats: np.ndarray) -> float | None:
    """Averages over long steady runs: single gaps are rounded to 20 ms, too coarse for a BPM."""
    if len(beats) < 8:
        return None
    gaps = np.diff(beats)
    steady = gaps[np.abs(gaps - np.median(gaps)) < 0.12 * np.median(gaps)]
    return float(60 / steady.mean()) if len(steady) >= 4 else None


@dataclass
class Grid:
    """The song cut into bars, with a description of the sound in each bar."""
    times: np.ndarray       # start of each bar, plus the end of the last one
    energy: np.ndarray
    voice: np.ndarray       # share of the bar in which somebody sings, 0-1
    similarity: np.ndarray  # bars x bars, -1 to 1


def bar_times(beats: np.ndarray, downbeats: np.ndarray, duration: float) -> np.ndarray:
    """Bar starts covering the whole song. Falls back to 2 s blocks for music without a beat."""
    if len(downbeats) >= 8:
        step = float(np.median(np.diff(downbeats)))
        t = list(downbeats)
        while t[0] - step > -0.1 * step:
            t.insert(0, max(0.0, t[0] - step))
        filled = [t[0]]
        for x in t[1:]:
            missing = round((x - filled[-1]) / step)
            if missing == 0:
                continue
            filled += list(np.linspace(filled[-1], x, missing + 1)[1:])
        while filled[-1] + step < duration:
            filled.append(filled[-1] + step)
        return np.append(filled, duration) if duration - filled[-1] > 0.3 * step else np.array(filled)
    return np.append(np.arange(0, duration - 1, 2.0), duration)


def voice_activity(vocals: np.ndarray | None, mix: np.ndarray) -> np.ndarray | None:
    """True for each 0.1 s in which the separated voice is clearly present."""
    if vocals is None:
        return None
    w = SR // 10
    n = min(len(vocals), len(mix)) // w
    v = np.sqrt((vocals[:n * w].reshape(n, w) ** 2).mean(1))
    m = np.sqrt((mix[:n * w].reshape(n, w) ** 2).mean(1))
    loud_voice = np.percentile(v, 95)
    if loud_voice < 0.08 * np.percentile(m, 95):
        return None  # only separation leftovers: an instrumental
    return _smooth((v > 0.2 * loud_voice).astype(float), 5) > 0.5


def first_voice(active: np.ndarray | None) -> float | None:
    """The first second from which somebody sings at least 2 of the next 4 seconds."""
    if active is None:
        return None
    return next((i / 10 for i in np.flatnonzero(active) if active[i:i + 40].mean() >= 0.5), None)


def build_grid(y, vocals, times, active) -> Grid:
    def per_bar(m, rate):
        out = []
        for a, b in zip(times[:-1], times[1:]):
            i, j = int(a * rate), max(int(a * rate) + 1, int(b * rate))
            part = m[..., i:j]
            # Two halves keep the order of chords inside a bar.
            halves = np.array_split(part, 2, axis=-1) if part.shape[-1] > 1 else [part, part]
            out.append(np.concatenate([h.mean(-1) if h.shape[-1] else np.zeros(m.shape[0]) for h in halves]))
        return np.array(out)

    rate = SR / HOP
    views = [librosa.feature.chroma_cqt(y=y, sr=SR, hop_length=HOP),
             librosa.feature.mfcc(y=y, sr=SR, hop_length=HOP, n_mfcc=14)[1:]]
    if active is not None:
        # The sung melody is the best clue: verses change, the chorus comes back.
        views.append(librosa.feature.chroma_cqt(y=vocals, sr=SR, hop_length=HOP))
        views.append(librosa.feature.mfcc(y=vocals, sr=SR, hop_length=HOP, n_mfcc=14)[1:])
    sims = []
    for v in views:
        f = per_bar(v, rate)
        f = (f - f.mean(0)) / (f.std(0) + 1e-6)
        f /= np.linalg.norm(f, axis=1, keepdims=True) + 1e-9
        sims.append(f @ f.T)

    rms = librosa.feature.rms(y=y, hop_length=HOP)
    energy = per_bar(rms, rate).mean(1)
    voice = np.zeros(len(times) - 1)
    if active is not None:
        voice = np.array([active[int(a * 10):max(int(a * 10) + 1, int(b * 10))].mean()
                          if int(a * 10) < len(active) else 0.0 for a, b in zip(times[:-1], times[1:])])
    return Grid(times, energy / (energy.max() + 1e-9), voice, np.mean(sims, 0))


def _window_similarity(sim: np.ndarray, w: int) -> np.ndarray:
    """Similarity between every two stretches of w bars, NaN where they overlap."""
    n = len(sim) - w + 1
    out = sum(sim[k:k + n, k:k + n] for k in range(w)) / w
    i = np.arange(n)
    out = out.copy()
    out[np.abs(i[:, None] - i[None]) < w] = np.nan
    return out


def _chorus_bars(times: np.ndarray) -> int:
    """4, 8 or 16 bars, whichever lasts closest to 16 seconds."""
    bar = float(np.median(np.diff(times)))
    return min((4, 8, 16), key=lambda b: abs(np.log(b * bar / 16)))


def _start_of_block(g: Grid, sim: np.ndarray, top: int, loud: np.ndarray) -> int:
    """Moves back to the lift that opens the repeated block, if `top` fell in the middle of it.

    The block may also hold the pre-chorus, which is quieter, or a second loud part after the chorus.
    """
    shift = int(np.nanargmax(sim[top])) - top

    def lift(i):
        return g.energy[i] - g.energy[max(0, i - 2):i].mean() if i else 0.0

    best = top
    for i in range(top - 1, max(-1, top - 17), -1):
        if i + shift < 0 or g.similarity[i, i + shift] < 0.5:
            break
        if loud[i] >= 0.9 * loud[top] and lift(i) >= 0.15 and lift(i) > 1.5 * lift(best):
            best = i
    return best


def find_chorus(g: Grid) -> tuple[float, float] | None:
    """The first appearance of the part that comes back, is loud and is sung."""
    w = _chorus_bars(g.times)
    n = len(g.energy) - w + 1
    if n < w + 1:
        return None
    sim = _window_similarity(g.similarity, w)
    best_match = np.nanmax(sim, axis=1)
    if np.nanmax(best_match) < 0.35:
        return None  # nothing comes back

    def mean_over_window(x):
        return np.convolve(x, np.ones(w) / w, mode="valid")

    loud = mean_over_window(g.energy)
    before = np.array([g.energy[max(0, i - 2):i].mean() if i else g.energy[0] for i in range(n)])
    after = np.array([g.energy[i + w:i + w + 2].mean() if i + w < len(g.energy) else 0 for i in range(n)])
    # A chorus starts with a lift and ends with a fall, which also pins down its exact bar.
    contrast = np.clip(g.energy[:n] - before, 0, None) + np.clip(g.energy[w - 1:w - 1 + n] - after, 0, None)
    score = 0.35 * _scale(best_match) + 0.35 * _scale(loud) + 0.2 * _scale(contrast)
    if g.voice.any():
        score = score + 0.2 * mean_over_window(g.voice)
    top = int(np.argmax(score))

    twins = [i for i in range(n) if i == top or (not np.isnan(sim[top, i]) and
             sim[top, i] >= 0.75 * best_match[top] and score[i] >= 0.8 * score[top])]
    first = min(twins)
    # Among neighbours one or two bars away, keep the best placed one.
    near = [i for i in twins if i - first <= 2]
    start = _start_of_block(g, sim, max(near, key=lambda i: score[i]), loud)
    return float(g.times[start]), float(g.times[start + w])


def repeated_lyrics(words) -> float:
    """Share of the three-word groups that are sung again at least 20 seconds away."""
    clean = [(w[0], "".join(c for c in w[2].lower() if c.isalnum())) for w in words or []]
    clean = [(t, text) for t, text in clean if text]
    groups = [(clean[i][0], tuple(text for _, text in clean[i:i + 3])) for i in range(len(clean) - 2)]
    times = {}
    for t, g in groups:
        times.setdefault(g, []).append(t)
    return float(np.mean([any(abs(t - u) > 20 for u in times[g]) for t, g in groups])) if groups else 0.0


def surely_no_chorus(g: Grid, words) -> bool:
    """Only when neither the lyrics nor the music come back. In doubt, the answer is no.

    With few clear words we cannot tell, so nothing is claimed.
    """
    if sum(len(w[2]) > 0 and w[1] > 0.3 for w in words or []) < 60:
        return False
    w = _chorus_bars(g.times)
    if len(g.energy) < 2 * w + 1:
        return False
    return repeated_lyrics(words) < 0.1 and float(np.nanmax(_window_similarity(g.similarity, w))) < 0.6


def choose_chorus(ours, parts, voice_start: float, duration: float | None = None):
    """Combines our measurement with the parts named by All-In-One. Returns ((start, end) or None, sure).

    When both methods point at the same place the answer is reliable. When they do not,
    All-In-One is right more often, but the user should check it.
    """
    choruses = [(a, b) for a, b, name in parts or [] if name == "chorus"]
    # A "chorus" that starts together with the song usually also covers the intro: ours is finer.
    if ours and any(a < 1 and a <= ours[0] < b for a, b in choruses):
        return ours, False
    named = [(a, b) for a, b in choruses if a >= voice_start - 1]
    if not named:
        return ours, False
    first = named[0]
    if ours and abs(ours[0] - first[0]) <= 3:
        return ours, True
    if ours and duration and ours[0] < duration / 2 < first[0]:
        return ours, False  # the first chorus cannot be that late if there is an earlier one
    return first, False


def _first_step_up(g: Grid, limit: float, chorus_start: float | None) -> float:
    """For music without voice: the bar that best splits a quiet opening from the rest.

    Only the part before the chorus counts, or the lift into the chorus would win.
    """
    e = g.energy if chorus_start is None else g.energy[g.times[:-1] < chorus_start - 0.05]
    best, where = 0.0, 0.0
    for i in range(1, len(e) - 3):
        if g.times[i] > limit:
            break
        quiet, rest = e[:i], e[i:]
        step = rest.mean() - quiet.mean()
        gain = step * step * i * (len(e) - i)
        if step >= 0.2 * rest.mean() and gain > best:
            best, where = gain, float(g.times[i])
    return where


def lyrics_start(words, limit: float = 60) -> float | None:
    """The first word that opens a real line: 5 or more words in 4 seconds, most of them clear.

    Shouts and voice effects in an intro give a word here and there, or very uncertain ones.
    """
    words = [w[:2] for w in words or [] if w[0] < limit]
    for i, (start, _) in enumerate(words):
        line = [p for t, p in words[i:] if t < start + 4]
        if len(line) >= 5 and np.mean(line) >= 0.5:
            return start
    return None


def find_intro_end(g: Grid, active: np.ndarray | None, chorus_start: float | None,
                   words=None, parts=None) -> float:
    """Where the lyrics start, or where the music really starts if nobody sings."""
    duration = g.times[-1]
    end = None
    if active is not None:
        end = lyrics_start(words)
        if end is None and parts:
            opening = 0.0
            for _, stop, name in parts:
                if name not in ("start", "intro"):
                    break
                opening = stop
            end = opening if opening > 1 else None
    if end is None and active is not None:
        end = first_voice(active)
        if end is not None and end > max(45.0, 0.3 * duration):
            end = None  # a long instrumental part, not an intro
    if end is None:
        end = _first_step_up(g, duration / 3, chorus_start)
    if chorus_start is not None:
        end = min(end, chorus_start)
    return 0.0 if end < 1 else float(end)


def find_drops(g: Grid) -> list[float]:
    """Bars where the energy jumps and stays up."""
    jumps = []
    for i in range(2, len(g.energy) - 1):
        after, before = g.energy[i:i + 2].mean(), g.energy[i - 2:i].mean()
        if after - before >= 0.2 and after >= 0.6:
            jumps.append((after - before, float(g.times[i])))
    kept = []
    for _, t in sorted(jumps, reverse=True):
        if all(abs(t - k) >= 8 for k in kept):
            kept.append(t)
    return sorted(kept)


def repetition(g: Grid) -> float:
    """How much of the song comes back later or came before, 0-1."""
    w = 4
    if len(g.energy) < 2 * w + 1:
        return 0.0
    with np.errstate(all="ignore"):
        best = np.nanmax(_window_similarity(g.similarity, w), axis=1)
    return float(np.clip(np.nanmean(best), 0, 1))
