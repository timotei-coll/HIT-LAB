"""Fast checks of the measurements, without the AI models (beats come from the known BPM)."""
import io

import numpy as np
import pytest
import soundfile as sf
import soxr

from audio import structure
from audio.loading import SR as FULL_SR, AudioError, load_song
from tests.synth import make_song

CASES = {
    "128 bpm": dict(bpm=128),
    "95 bpm": dict(bpm=95),
    "no intro": dict(bpm=120, layout=(("verse", 16), ("chorus", 8), ("verse", 16), ("chorus", 8), ("outro", 4))),
    "chorus first": dict(bpm=110, layout=(("chorus", 8), ("verse", 16), ("chorus", 8), ("verse", 16), ("chorus", 8))),
    "140 bpm, long intro": dict(bpm=140, layout=(("intro", 16), ("verse", 16), ("chorus", 8), ("verse", 8),
                                                 ("chorus", 8), ("outro", 8))),
}


def measure(**kwargs):
    song, truth = make_song(**kwargs)
    y = soxr.resample(song, FULL_SR, structure.SR)
    duration = len(y) / structure.SR
    beats = np.arange(0, duration - 1, 60 / truth["bpm"])
    grid = structure.build_grid(y, None, structure.bar_times(beats, beats[::4], duration), None)
    chorus = structure.find_chorus(grid)
    return y, grid, chorus, structure.find_intro_end(grid, None, chorus and chorus[0]), truth


@pytest.mark.parametrize("name", CASES)
def test_intro_and_chorus(name):
    y, grid, chorus, intro_end, truth = measure(**CASES[name])
    assert chorus is not None
    assert chorus[0] == pytest.approx(truth["chorus_start"], abs=2)
    assert intro_end == pytest.approx(truth["intro_end"], abs=2)
    energy = structure.energy_per_second(y)
    assert len(energy) == len(y) // structure.SR
    assert energy.min() >= 0 and energy.max() == pytest.approx(1, abs=1e-6)
    assert 0 <= structure.repetition(grid) <= 1


def test_chorus_followed_by_an_equally_loud_part():
    """The start is where the repeated block lifts off, not the loudest bars inside it."""
    n = 64
    energy = np.full(n, 0.6)
    similarity = np.full((n, n), -0.1)
    for start in (12, 40):  # each block: 2 bars of pre-chorus, 8 of chorus, 4 of post-chorus
        energy[start:start + 2] = 0.4
        energy[start + 2:start + 10] = 0.85
        energy[start + 10:start + 14] = 0.95
    for k in range(14):
        similarity[12 + k, 40 + k] = similarity[40 + k, 12 + k] = 0.95
    np.fill_diagonal(similarity, 1)
    grid = structure.Grid(np.arange(n + 1) * 2.0, energy, np.ones(n), similarity)
    assert structure.find_chorus(grid)[0] == 28.0


@pytest.mark.parametrize("ours, parts, expected", [
    ((48, 64), [(0, 15, "intro"), (46, 62, "chorus")], ((48, 64), True)),       # agree: keep ours, it is finer
    ((90, 106), [(0, 15, "verse"), (46, 62, "chorus")], ((46, 62), False)),     # disagree: trust the model
    ((48, 64), [(0, 15, "chorus"), (47, 62, "chorus")], ((48, 64), True)),      # no chorus before the singing
    ((48, 64), [(0, 60, "verse")], ((48, 64), False)),
    ((48, 64), None, ((48, 64), False)),
    (None, [(46, 62, "chorus")], ((46, 62), False)),
    (None, None, (None, False)),
])
def test_two_chorus_methods_are_combined(ours, parts, expected):
    assert structure.choose_chorus(ours, parts, voice_start=10) == expected


def test_lyrics_start_skips_shouts():
    line = [(9 + i * 0.4, 0.8) for i in range(8)]
    assert structure.lyrics_start([(0.5, 0.9), (3, 0.7)] + line) == 9
    assert structure.lyrics_start([(i * 0.3, 0.2) for i in range(10)]) is None
    assert structure.lyrics_start([]) is None and structure.lyrics_start(None) is None


def test_drop_at_the_chorus():
    _, grid, _, _, truth = measure(bpm=128)
    assert any(abs(d - truth["chorus_start"]) <= 2 for d in structure.find_drops(grid))


def test_noise_has_no_chorus():
    y = np.random.default_rng(1).normal(size=60 * structure.SR).astype(np.float32) * 0.1
    grid = structure.build_grid(y, None, structure.bar_times(np.array([]), np.array([]), 60), None)
    assert structure.find_chorus(grid) is None


def wav(y, sr=FULL_SR):
    f = io.BytesIO()
    sf.write(f, y, sr, format="WAV")
    return f.getvalue()


@pytest.mark.parametrize("data, code", [
    (b"", "bad_audio"),
    (b"not music at all" * 100, "bad_audio"),
    (wav(np.zeros(FULL_SR * 20)), "bad_audio"),
    (wav(np.ones(FULL_SR * 3) * 0.1), "bad_audio"),
    (b"x" * (30 * 1024 * 1024 + 1), "file_too_large"),
    (wav(np.ones(8000 * 601) * 0.1, 8000), "file_too_large"),
])
def test_bad_files_get_a_clear_error(data, code):
    with pytest.raises(AudioError) as e:
        load_song(data)
    assert e.value.code == code


def test_mono_at_another_rate_is_accepted():
    y = load_song(wav(np.sin(np.arange(16000 * 12) / 20) * 0.5, 16000))
    assert y.shape == (2, FULL_SR * 12)


def test_first_chorus_is_not_in_the_second_half():
    assert structure.choose_chorus((35, 51), [(150, 170, "chorus")], 5, 190) == ((35, 51), False)
    assert structure.choose_chorus((9, 25), [(0, 40, "chorus"), (55, 70, "chorus")], 8, 190) == ((9, 25), False)


def sung(texts):
    return [(i * 1.0, 0.9, t) for i, t in enumerate(texts)]


def test_no_chorus_is_said_only_when_nothing_comes_back():
    n = 60
    different = structure.Grid(np.arange(n + 1) * 2.0, np.ones(n), np.ones(n), np.eye(n))
    alike = structure.Grid(different.times, different.energy, different.voice, np.ones((n, n)))
    story, refrain = sung(f"w{i}" for i in range(100)), sung(f"w{i % 30}" for i in range(100))
    assert structure.repeated_lyrics(story) == 0 and structure.repeated_lyrics(refrain) > 0.9
    assert structure.surely_no_chorus(different, story)
    assert not structure.surely_no_chorus(alike, story)         # the music comes back
    assert not structure.surely_no_chorus(different, refrain)   # the lyrics come back
    assert not structure.surely_no_chorus(different, story[:30]) and not structure.surely_no_chorus(different, None)


def test_two_answers_only_when_they_are_close():
    from audio.models import combine, leading
    assert leading({"pop": 0.5, "rock": 0.4, "trap": 0.1}, 0.6) == ["pop", "rock"]
    assert leading({"pop": 0.7, "rock": 0.2, "trap": 0.1}, 0.6) == ["pop"]
    both = combine({"pop": 0.5, "rock": 0.3, "other": 0.2}, [{"pop": 0.2, "rock": 0.8}], 1.0)
    assert both["rock"] > both["pop"] and sum(both.values()) == pytest.approx(1)
